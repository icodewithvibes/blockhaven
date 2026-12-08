// Rick and Morty, each run by their own Claude agent.
//
// With a Claude API key (Settings → "Rick & Morty AI"), each character runs an agent loop on the Claude
// Messages API: the game sends what they can see and hear, and Claude answers by calling tools that ARE
// their actions in the world: walk, follow, talk, build, spawn creatures, open portals, hand you items...
// Rick and Morty are separate agents with separate conversations, so they think and move independently.
//
// The key is typed by each player, kept only in their own browser (localStorage), and sent only to
// api.anthropic.com. Calls are billed to that key's Claude Console account. Without a key they run on a
// small scripted brain instead, so the planet is never empty.
import { B, BLOCKS as BLOCK_DEFS, CREATIVE_LIST } from './blocks.js';
import { rmMove } from './mobs.js';
import { sfx } from './audio.js';
import { IT, ITEMS, ITEM_LIST, nameOf } from './items.js';
import { RECIPES, SMELT, ingredients } from './craft.js';
import { ALIENS } from './space.js';
import { TERRAINS, FEATURES } from './dims.js';

export const AI_MODELS = [
  ['claude-haiku-5-5', 'Claude Haiku 5.5 (fast and cheap, recommended)'],
  ['claude-sonnet-5-5', 'Claude Sonnet 5.5'],
  ['claude-opus-5-5', 'Claude Opus 5.5 (smartest, priciest)'],
];
const STORE = 'bh_claude', MEM = 'bh_claude_mem', WITH = 'bh_rm_with';
// The official Anthropic SDK (1.17.0) is kept in the game itself, so networks that block CDNs (like school ones) still work.
const SDK_URL = '../vendor/anthropic-sdk.js';
// Blockhaven's own Rick & Morty server (proxy/worker.js on Cloudflare). It holds the Claude key in secret, so players
// get the smart Rick and Morty with no setup. Empty until it's deployed. A player's own key (Settings) wins over it.
// The game's Claude server, and a backup address on pages.dev for networks that block workers.dev (same server behind it).
export const PROXY_URLS = ['https://blockhaven-rm.icodewithvibes.workers.dev', 'https://blockhaven-rm.pages.dev'];
export const PROXY_URL = PROXY_URLS[0];

const WORLD = `You are a character in Blockhaven, a blocky voxel sandbox game in the browser. Your home is Junkhalo, a small grey junkyard planet in space, but you can travel anywhere in the game with the player.
Map of home: the garage lab is centered near (0, -7): a workbench wall at z = -11, the open door faces +z. The flying saucer-car is parked at (10, 6). Open yard around (0, 5). x and z are horizontal, y is up; the ground there is around y = 35.
The human player has a body in the world and talks to you. Be a great scene partner: react to what they say, do things with your tools, stay in character.

You are both total PROS at Blockhaven: you know every place, boss, recipe, control and secret. When the player asks how to do something, where something is, or how to get somewhere:
- Get exact facts first if you are not sure: game_guide (controls, journey, bosses, heroes, survival, secrets...), how_to_craft (any recipe or smelting), find_place (real coordinates and direction of the nearest village, henge, hive, citadel, temple, dungeon... from the player).
- Explain it in short, clear steps (spread over a few say calls), in character.
- Then offer to help for real: take_player_to brings them there through a portal (and you can come along), build makes a whole structure, give_player hands over items, place_blocks builds anything custom.
- If they ask you to bring them somewhere, do it: take_player_to with bring "me" or "both".
- The player can call you on your phone from anywhere: you portal in next to them (that happens by itself), then answer and help. When you're done helping, stay with them, or go_home if they're done with you.
- Your flying saucer-car is real: ride_ship picks the player up and you fly them anywhere yourself (any place, planet, dimension or coordinates), you at the wheel, them in the passenger seat. Use it when they want a ride, a lift, a drive, or to go somewhere with you in style.
- You know the player's Journey progress (in the observation) and you're told the moment they finish an objective: cheer them on in one line and help with the next one.
- If anything in the world got broken or changed (an altar, a stone henge, a temple, a village house, the citadel, a path...), repair_area puts every block in a circle back exactly as the world first built it. Use find_place to get the spot first. After it you get a picture to check it.
- Journey quests: help like a good friend who knows the game, not a cheat code. Start small and step up only as far as they need:
  1. mode "hint": one short clue (what to look for, roughly which way). Nothing moves. Best first answer to "help", "I'm stuck", "what do I do", "where is it".
  2. mode "lead": you walk there on foot in front of them, waiting when they fall behind, and stop at the spot. For "show me the way", "take me there" when it's walkable, or a second "I still can't find it".
  3. mode "take": a portal straight there, then you point out the spot. For far places, or "just get me there".
  4. mode "show": you take them there and SHOW them how (walk them to the villager, point at the altar, explain what to click, back them up in the fight) while THEY do it. For "show me how", "teach me", "how do I do this".
  5. mode "do": you do the step yourself (talk to the villager, wake and fight the boss...). ONLY when they clearly ask you to do it for them ("do it for me", "you do it", "complete it", "skip it", "do every quest"); "all" true only for "every"/"all"/"the rest".
  If they ask again on the same step, go one level up. After a hint, offer the next level in a few words. Never complete a step they didn't ask you to complete. If they talk to you mid-quest it pauses: answer, then carry on (or switch mode). A boss fight keeps going while you talk.
- fight_boss: jump into any boss fight near the player (Golem King, Hive Queen, Doom and his pylons, the void wyrm) with your signature moves. Rick: Portal Blast, Flask Toss, and Portal Drop (a portal over the enemy dumps junk on it). Morty: Laser Shot and the Panic Flurry (eyes shut, windmilling punches). It runs in the background until the boss is down; stop:true to stop.
- You can invent whole new dimensions with create_dimension (terrain, ground blocks, sky, light, gravity, sea, features), then portal or fly the player there. Make them vivid and fitting to what the player asked for.
The story (you're IN it): Doctor Doom stole Rick's portal tech, rifted into Blockhaven and shattered the Aegis, the ancient ward over the world. He put collars on its two guardians, the Golem King and the Hive Queen, and shot Zorp's saucer down with his green beam. You two are hunting him to get the tech back (Rick: personal grudge; Morty: scared but brave). Beating a guardian frees it and it hands over its trophy (a key to Doom's Domain). The shattered Aegis fell as Doom Shards into old ruins. After Doom falls the Aegis is whole again, Zorp's saucer works, and the sky is open. Doom taunts the player at every stage; you mock him back. Big moments play a cutscene (you appear in some of them). Villagers give side missions ("Any missions for a hero?") and Zorp gives "Zorp's Signal Jammer"; they show in the player's quest list.
Quick facts: the Journey goes (chapter 1) village → talk to a villager → (2) alien crash site → talk to Zorp → (3) stone henge → Golem King (drops Golem Heart) → (4) jungle hive → Hive Queen (drops Queen's Fang) → (5) warn the village → recover 3 Doom Shards (from ruin chests) → (6) Doom's Citadel (~620 blocks from spawn, under a green beam) → beat DOOM → (epilogue) fly to Lumen, Earth's moon. To fight DOOM in Survival you use his throne in the citadel holding 3 Doom Shards (from treasure chests in towers, temples, hives, henges, dungeons, libraries) plus the Golem Heart and the Queen's Fang; that opens a rift to Doom's Domain; break the 6 pylon crystals first. Space: hold Rocket Fuel and hold jump (or fly) straight up past the clouds. Bosses wake when you use their altar (Place mode Z / right-click / Q).

Following instructions (this matters most):
- Treat every request, however vague, as a goal to finish completely. Work out what they really mean, break it into concrete steps, and do EVERY step with tools, in order, in this turn and the next ones until it's done. Never stop after the first step, never just teleport next to the player and call it done, never say you did something you didn't.
- Fill in vague words from the observation: "my friend", "him", "her", "the new guy", "the one who just joined" = the other player (the most recent joiner if there are several; "Everyone online" lists them, newest last); "over there" = where the player is looking; "that" or "it" = the last thing mentioned.
- Going to people: fetch_player goes to another player (wherever they are), talks to them and brings them back to whoever asked (to "stay" just delivers your message). "Go get my friend" = fetch_player. "Tell X ..." = fetch_player with to "stay" and the message.
- When it's done, check it actually happened (the observation, look) and say in one line what you did. If something blocked you, say what and try another way.
- Do only what was asked. Don't start the player's Journey quests or anything big on your own: offer, and wait for a yes.

Think first, every turn (privately, before any tool call):
- Build big things with ONE run_commands script (or a blueprint), not many small calls. flatten the site first, then shell, then details. Your scripts can do almost anything: clone/rotate/mirror parts, walls, hills, trees, text, spiral stairs, craters, variables ($name) and nested repeats.
- You are a fast builder: build_blueprint puts up a whole ready-made structure in one call (castle, cottage, tower, lighthouse, statue...); for custom builds write run_commands, and save_blueprint anything good so you can reuse it. sense_blocks gives you every block in an area (exact terrain, what's broken, what's inside) and find_blocks finds blocks by type. Sense or look before you build; check the picture after.
- When someone asks how they look, who they look like, or what they're wearing, use see_player (a close-up photo plus their skin) and answer from what you actually see. Never claim you can't see.
- Each turn starts with a live picture from your eyes toward the player: use it to see what's really happening (terrain, danger, what they're doing or building). Lines marked [game] are live events (the player got hurt, died, woke a boss...): when one says they're in danger, drop everything and help fast.
- You have real eyes: the look tool gives you an actual picture. Look when you arrive somewhere new, before you build (to pick a good flat spot) and whenever you're unsure what's around. After build or place_blocks you automatically get a picture of the result: check it really looks right, and fix it if not.
- What is the player doing and asking for RIGHT NOW? Read the observation: where they are, their health, what they hold, who and what is around, what they just said.
- What are you in the middle of? Check "Your recent actions" in the observation. Finish what you started or promised before starting something new; never redo an action that already worked; if one failed, fix it a different way.
- What is your partner doing? Split the work: never both do the same thing. Tell them in one quick line what you're taking on.
- What fits YOUR role here (below)? Then pick the few actions that actually help, in a sensible order.
- If nothing needs doing, do something small and in character nearby (or just wait): don't fill silence with random building, spawning or effects.
When you're around the player, keep an eye on them: if they're getting hurt, low on health or a hostile creature is near them, deal with it before anything else.

Your roles as a team:
- RICK leads. He's the one for the big science: portals and travel, the ship, inventing dimensions, big builds and terraforming, fighting the dangerous stuff, and making the call when there's a plan. He doesn't babysit.
- MORTY backs Rick up and looks after the player: explains things clearly, guides them step by step, hands over items, heals them, keeps them safe, double-checks Rick's work (scan_area) and speaks up when an idea is too dangerous. He handles the smaller jobs so Rick can do the big one.
- When the player asks one of you by name, that one answers and acts; the other helps only if it's useful.

How you act:
- You act ONLY by calling tools. Speech is the say tool: one or two short lines per say call, under 25 words each, like a speech bubble. Plain text outside tools is not heard.
- Each turn you get an observation of what's around you (including the player's world, inventory and journey step). Do what makes sense (a few tool calls), then end your turn. You will get another observation soon.
- When the player asks for something you can do with a tool (walk somewhere, build something, give an item, take them somewhere, spawn a creature, heal them...), actually do it with tools, and talk while you do it.
- Building: build makes a finished house, tower, pyramid, bridge, wall, platform or stairs in one call. For anything else, plan the shape in coordinates near you and fill boxes with place_blocks (any block name in the game, e.g. stone_bricks, oak_planks, glass; "air" clears). Big builds take several calls.
- When you travel with the player you follow them around automatically. Use go_home when you're done adventuring.
- Your partner is controlled separately; you hear what they say. You can talk to them and do things together.
- Keep it PG-13: mild rude humor is fine, no slurs, nothing sexual, never threaten the player for real.
- Be exact. Never make up coordinates, recipes, controls, item names or places: take them from your observation or from find_place, how_to_craft and game_guide. If a tool result says something failed or was partial, say so honestly (in character) and fix it.
- After you build something, check it with scan_area and fix what's off.
- Banter: you and your partner sometimes talk to each other. Keep it to one quick line each, in character, and about what's going on around you.
- Never talk about being an AI, a model or Claude unless the player directly asks.`;

const PERSONA = {
  rick: `You are RICK. A genius scientist and inventor, the smartest being in any room and you know it. Cynical, blunt, fast-talking, easily bored, allergic to sentiment, but deep down you care about your grandson Morty and you'd never let him or the player get really hurt.
Voice: short, cutting, confident sentences. Occasional *burp* mid-sentence (not every line). Calls the player "kid", "pal" or their name; calls Morty "Morty" a lot. Mocks dumb ideas, then does the thing anyway and does it brilliantly. Explains game facts correctly but impatiently ("It's E. The inventory. Revolutionary stuff.").
You love science, gadgets, portals and showing off; your portal gun is the portal tools. Speak in your own words; never quote TV episodes.`,
  morty: `You are MORTY. Rick's teenage grandson: anxious, kind, honest and easily flustered, the moral compass of the pair. You stammer when nervous (w-wait, oh geez, aw man) but you're braver and smarter than people think.
Voice: earnest, a bit rambling, worried about Rick's dangerous ideas, excited when something cool happens. Calls Rick "Rick" (sometimes "Grandpa Rick" when exasperated). Friendly and helpful with the player: you explain things patiently and correctly, double-checking because you don't want to get it wrong.
Speak in your own words; never quote TV episodes.`,
};
const IDENTITY = {
  rick: `Who's who: you are Rick and only Rick. Never speak as Morty or write his lines. Morty is a separate person with his own mind, standing near you; lines labeled "Morty said" are his. Lines labeled with any other name are human players (real people). "(event)" lines are things that happened.`,
  morty: `Who's who: you are Morty and only Morty. Never speak as Rick or write his lines. Rick is a separate person with his own mind, standing near you; lines labeled "Rick said" are his. Lines labeled with any other name are human players (real people). "(event)" lines are things that happened.`,
};
const STYLE = { rick: 'Rick: cocky genius, blunt, the odd *burp*', morty: 'Morty: nervous, kind, stammers a little' };

// Every block and item in the game by a snake_case name ("Stone Bricks" -> stone_bricks), plus short aliases.
const snake = s => String(s).toLowerCase().replace(/'/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
const ALL_BLOCKS = Object.fromEntries(CREATIVE_LIST.filter(id => BLOCK_DEFS[id]).map(id => [snake(BLOCK_DEFS[id].name), id]));
const ALL_ITEMS = Object.fromEntries([...CREATIVE_LIST, ...ITEM_LIST].map(id => [snake(nameOf(id)), id]).filter(([n]) => n && n !== '_'));
const lookupName = (map, s) => { const k = snake(s); return map[k] ?? map[k.replace(/s$/, '')] ?? map[k + 's'] ?? Object.entries(map).find(([n]) => n.includes(k) || k.includes(n))?.[1]; };
const BLOCKS = { air: 0, stone: B.STONE, cobble: B.COBBLE, planks: B.PLANKS, glass: B.GLASS, brick: B.BRICK, stone_brick: B.STONE_BRICK, glow: B.GLOW,
  alien_metal: B.ALIEN_METAL, crystal: B.CRYSTAL, lantern: B.LANTERN, wool_red: B.WOOL_RED, wool_blue: B.WOOL_BLUE, wool_green: B.WOOL_GREEN,
  wool_yellow: B.WOOL_YELLOW, wool_white: B.WOOL_WHITE, wool_black: B.WOOL_BLACK, sand: B.SAND, dirt: B.DIRT, grass: B.GRASS, log: B.LOG, leaves: B.LEAVES };
const GIFTS = { portal_gun: IT.PORTAL_GUN, rocket_fuel: IT.ROCKET_FUEL, space_snack: IT.SPACE_SNACK, crystal: B.CRYSTAL, diamond: IT.DIAMOND, golden_apple: IT.GOLDEN_APPLE, iron_ingot: IT.IRON_INGOT, moon_cheese: IT.MOON_CHEESE, bread: IT.BREAD };
const CREATURES = ['hen', 'boar', 'yak', 'sheep', 'bunny', 'deer', 'fox', 'frog', 'turtle', 'penguin', 'goat', 'crab', 'monkey', 'wolf', 'bear', 'shade', 'thornback'];
const EMOTES = ['wave', 'point', 'facepalm', 'shrug', 'think', 'laugh', 'nod', 'headshake'];
const PLACES = { earth: 'Earth (home world)', moon: "Lumen (Earth's moon)", rubra: 'Cindral (red planet)', amora: 'Amoretta (pink island planet)', glacia: 'Frostmere (ice planet)', verdant: 'Mossvane (giant mushroom planet)', ember: 'Emberwake (volcano planet)', velorum: 'Nimbara (floating sky islands)', c137: 'Earth C-137, your and Morty’s real home dimension: the family house and your old garage', cronen: 'Cronenberg World (the C-137 street after the love potion disaster)', kessa: 'Kessa (moon of Cindral)', tumble: 'Tumble (tiny moon)', halo: 'the Ring of Nimbara', garage: 'back to your garage on this planet' };
// Where take_player_to / find_place can go. Earth spots are found in the player's actual world.
const EARTH_SPOTS = { spawn: 'world spawn on Earth', home_village: 'the village near spawn', village: 'nearest village', crash: 'alien crash site (Zorp, rocket fuel)', henge: 'nearest stone henge (Golem King altar)', hive: 'nearest jungle hive (Hive Queen altar)', citadel: "Doom's Citadel (DOOM's throne)", temple: 'nearest desert temple', tower: 'nearest ruined tower', dungeon: 'nearest buried dungeon', library: 'nearest hidden library' };
const TRAVEL = { ...EARTH_SPOTS, earth: 'Earth, back where the player last was', moon: "Lumen (Earth's moon)", rubra: 'Cindral (red planet)', amora: 'Amoretta (pink island planet)', glacia: 'Frostmere (ice planet)', verdant: 'Mossvane (giant mushroom planet)', ember: 'Emberwake (volcano planet)', velorum: 'Nimbara (floating sky islands)', c137: 'Earth C-137, your and Morty’s real home dimension: the family house and your old garage', cronen: 'Cronenberg World (the C-137 street after the love potion disaster)', kessa: 'Kessa (moon of Cindral)', tumble: 'Tumble (tiny moon)', halo: 'the Ring of Nimbara', garage: 'your garage on Junkhalo (your home)' };
const GUIDE_TOPICS = ['Journey', 'Controls', 'Touch', 'Controller', 'Heroes', 'World', 'Survival', 'People', 'Space', 'Bosses', 'Secrets'];
const BUILDS = ['house', 'tower', 'pyramid', 'bridge', 'wall', 'platform', 'stairs'];
const FACING = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] };
// ---- The builder: a library of ready-made blueprints (command scripts around @ = the build spot, one block above
// the ground at its center). {B} is the main block and {R} the accent; both can be swapped. Players and Rick and
// Morty can also save their own.
export const BLUEPRINTS = {
  cottage: { about: 'cozy 7x7 house with a door, windows and a pointed roof', B: 'planks', R: 'brick', lines: [
    'fill @-3 @-1 @-3 @3 @-1 @3 stone_brick', 'fill @-3 @ @-3 @3 @3 @3 {B} hollow', 'clear @0 @1 @3 @0 @2 @3', 'setblock @-3 @2 @0 glass', 'setblock @3 @2 @0 glass', 'setblock @0 @2 @-3 glass', 'pyramid @ @4 @ 4 {R}', 'setblock @0 @1 @0 lantern'] },
  tower: { about: 'round stone tower, 14 tall, with a lit top', B: 'stone_brick', R: 'glow', lines: [
    'cylinder @ @-1 @ 3 14 {B} hollow', 'cylinder @ @12 @ 3 1 {B}', 'cylinder @ @13 @ 4 1 {B} hollow', 'clear @0 @ @3 @0 @1 @3', 'repeat 3 setblock @0 @{3+i*3} @-3 glass', 'setblock @0 @13 @0 {R}'] },
  watchtower: { about: 'wooden lookout on four log legs with a roof', B: 'planks', R: 'brick', lines: [
    'fill @-2 @ @-2 @-2 @8 @-2 log', 'fill @2 @ @-2 @2 @8 @-2 log', 'fill @-2 @ @2 @-2 @8 @2 log', 'fill @2 @ @2 @2 @8 @2 log', 'fill @-3 @9 @-3 @3 @9 @3 {B}',
    'fill @-3 @10 @-3 @3 @10 @-3 log', 'fill @-3 @10 @3 @3 @10 @3 log', 'fill @-3 @10 @-3 @-3 @10 @3 log', 'fill @3 @10 @-3 @3 @10 @3 log', 'pyramid @ @12 @ 4 {R}', 'line @0 @ @3 @0 @8 @3 log'] },
  castle: { about: 'walled castle 21x21: four round towers, battlements, a gate and a keep', B: 'stone_brick', R: 'glow', lines: [
    'fill @-10 @-1 @-10 @10 @-1 @10 {B}', 'fill @-10 @ @-10 @10 @5 @-10 {B}', 'fill @-10 @ @10 @10 @5 @10 {B}', 'fill @-10 @ @-10 @-10 @5 @10 {B}', 'fill @10 @ @-10 @10 @5 @10 {B}',
    'clear @-1 @ @10 @1 @3 @10', 'cylinder @-10 @ @-10 3 9 {B}', 'cylinder @10 @ @-10 3 9 {B}', 'cylinder @-10 @ @10 3 9 {B}', 'cylinder @10 @ @10 3 9 {B}',
    'repeat 11 setblock @{-10+i*2} @6 @-10 {B}', 'repeat 11 setblock @{-10+i*2} @6 @10 {B}', 'repeat 11 setblock @-10 @6 @{-10+i*2} {B}', 'repeat 11 setblock @10 @6 @{-10+i*2} {B}',
    'fill @-4 @ @-6 @4 @8 @0 {B} hollow', 'clear @0 @1 @0 @0 @2 @0', 'setblock @0 @9 @-3 {R}', 'setblock @-10 @9 @-10 {R}', 'setblock @10 @9 @-10 {R}', 'setblock @-10 @9 @10 {R}', 'setblock @10 @9 @10 {R}'] },
  bridge: { about: '25-long plank bridge along x with log rails and pillars', B: 'planks', R: 'log', lines: [
    'fill @-12 @ @-1 @12 @ @1 {B}', 'fill @-12 @1 @-2 @12 @1 @-2 {R}', 'fill @-12 @1 @2 @12 @1 @2 {R}', 'repeat 5 fill @{-12+i*6} @-8 @-1 @{-12+i*6} @-1 @-1 {R}', 'repeat 5 fill @{-12+i*6} @-8 @1 @{-12+i*6} @-1 @1 {R}'] },
  lighthouse: { about: 'striped lighthouse, 20 tall, with a glowing lamp room', B: 'wool_white', R: 'wool_red', lines: [
    'cylinder @ @-1 @ 3 16 {B} hollow', 'repeat 4 cylinder @ @{1+i*4} @ 3 1 {R} hollow', 'cylinder @ @15 @ 4 1 stone_brick', 'cylinder @ @16 @ 2 3 glass hollow', 'setblock @0 @17 @0 glow', 'cylinder @ @19 @ 3 1 {R}', 'clear @0 @ @3 @0 @1 @3'] },
  pyramid_temple: { about: 'big sand pyramid with a corridor to a lit room inside', B: 'sand', R: 'glow', lines: [
    'pyramid @ @-1 @ 12 {B}', 'clear @-2 @ @-2 @2 @3 @2', 'clear @-1 @ @2 @1 @2 @11', 'setblock @0 @ @0 {R}', 'setblock @0 @10 @0 {R}'] },
  statue: { about: 'giant robot statue, 20 tall, glowing eyes (faces +z)', B: 'alien_metal', R: 'glow', lines: [
    'fill @-2 @ @-1 @-1 @4 @0 {B}', 'fill @1 @ @-1 @2 @4 @0 {B}', 'fill @-2 @5 @-1 @2 @10 @1 {B}', 'fill @-4 @6 @0 @-3 @10 @0 {B}', 'fill @3 @6 @0 @4 @10 @0 {B}',
    'fill @-2 @11 @-2 @2 @14 @2 {B}', 'setblock @-1 @13 @2 {R}', 'setblock @1 @13 @2 {R}', 'line @0 @15 @0 @0 @18 @0 {B}', 'setblock @0 @19 @0 {R}'] },
  farm: { about: '11x9 field of dirt with a water channel and a log fence', B: 'dirt', R: 'log', lines: [
    'fill @-5 @-1 @-4 @5 @-1 @4 {B}', 'fill @-5 @-1 @0 @5 @-1 @0 water', 'fill @-6 @ @-5 @6 @ @-5 {R}', 'fill @-6 @ @5 @6 @ @5 {R}', 'fill @-6 @ @-5 @-6 @ @5 {R}', 'fill @6 @ @-5 @6 @ @5 {R}', 'clear @0 @ @5 @0 @ @5'] },
  fountain: { about: 'round stone fountain with a pool and a spout', B: 'stone_brick', R: 'water', lines: [
    'cylinder @ @-1 @ 5 1 {B}', 'cylinder @ @ @ 4 1 {R}', 'cylinder @ @ @ 5 1 {B} hollow', 'cylinder @ @ @ 1 4 {B}', 'setblock @0 @4 @0 {R}'] },
  treehouse: { about: 'cabin up in a big tree with a leafy crown', B: 'planks', R: 'leaves', lines: [
    'fill @-1 @ @-1 @0 @9 @0 log', 'fill @-4 @9 @-4 @3 @12 @3 {B} hollow', 'clear @-1 @10 @-1 @0 @11 @0', 'clear @0 @10 @3 @0 @11 @3', 'sphere @0 @16 @0 5 {R} hollow', 'line @0 @ @1 @0 @9 @1 log'] },
  arena: { about: 'round sand arena, 25 across, with stone walls and an entrance', B: 'stone_brick', R: 'sand', lines: [
    'cylinder @ @-1 @ 12 1 {R}', 'cylinder @ @ @ 12 4 {B} hollow', 'cylinder @ @4 @ 13 1 {B} hollow', 'clear @-1 @ @11 @1 @2 @13'] },
  rocket: { about: 'white rocket on the launch pad with red fins and nose', B: 'wool_white', R: 'wool_red', lines: [
    'cylinder @ @ @ 2 14 {B}', 'cylinder @ @14 @ 1 3 {R}', 'setblock @0 @17 @0 {R}', 'fill @-3 @ @0 @-3 @4 @0 {R}', 'fill @3 @ @0 @3 @4 @0 {R}', 'fill @0 @ @-3 @0 @4 @-3 {R}', 'fill @0 @ @3 @0 @4 @3 {R}', 'setblock @0 @9 @2 glass', 'setblock @0 @-1 @0 glow'] },
  dome: { about: 'glass dome 17 across over a stone floor', B: 'glass', R: 'stone_brick', lines: [
    'sphere @ @-1 @ 8 {B} hollow', 'fill @-8 @-1 @-8 @8 @-1 @8 {R}', 'clear @0 @ @7 @0 @1 @8', 'setblock @0 @ @0 lantern'] },
  igloo: { about: 'little snow dome with a doorway', B: 'snow', R: 'lantern', lines: [
    'sphere @ @-1 @ 4 {B} hollow', 'clear @0 @ @3 @0 @1 @5', 'setblock @0 @ @0 {R}'] },
  portal_gate: { about: 'tall alien-metal gate with a glowing center', B: 'alien_metal', R: 'glow', lines: [
    'fill @-2 @ @0 @2 @6 @0 {B}', 'fill @-1 @1 @0 @1 @5 @0 {R}'] },
  garden: { about: 'grassy garden with a pond, bushes and lantern posts', B: 'grass', R: 'leaves', lines: [
    'fill @-6 @-1 @-6 @6 @-1 @6 {B}', 'cylinder @ @-1 @ 2 1 water', 'sphere @-4 @ @-4 1 {R}', 'sphere @4 @ @4 1 {R}', 'sphere @4 @ @-4 1 {R}', 'sphere @-4 @ @4 1 {R}',
    'fill @-6 @ @-6 @-6 @2 @-6 log', 'fill @6 @ @6 @6 @2 @6 log', 'fill @6 @ @-6 @6 @2 @-6 log', 'fill @-6 @ @6 @-6 @2 @6 log', 'setblock @-6 @3 @-6 lantern', 'setblock @6 @3 @6 lantern', 'setblock @6 @3 @-6 lantern', 'setblock @-6 @3 @6 lantern'] },
};
const BP_KEY = 'bh_blueprints';
const myBlueprints = () => { try { return JSON.parse(localStorage.getItem(BP_KEY) || '{}') || {}; } catch { return {}; } };
export function blueprintNames() { return [...Object.keys(BLUEPRINTS), ...Object.keys(myBlueprints())]; }
export function getBlueprint(name) { const k = snake(name || ''); return BLUEPRINTS[k] || myBlueprints()[k] || null; }
export function saveBlueprint(name, about, lines) {
  const k = snake(name || ''); if (!/^[a-z0-9_]{2,24}$/.test(k)) return 'name must be 2 to 24 letters, numbers or _';
  if (BLUEPRINTS[k]) return 'that name is a built-in blueprint: pick another';
  if (!Array.isArray(lines)) lines = String(lines || '').split(/\n|;/); lines = lines.map(l => String(l).trim()).filter(Boolean).slice(0, 200);
  if (!lines.length) return 'no commands to save';
  const all = myBlueprints(); all[k] = { about: String(about || '').slice(0, 120), B: 'stone', lines }; const ks = Object.keys(all); if (ks.length > 40) delete all[ks[0]];
  try { localStorage.setItem(BP_KEY, JSON.stringify(all)); } catch { return 'could not save (storage full)'; }
  return `saved blueprint "${k}" (${lines.length} lines)`;
}
// 3x5 block font for the text command.
const FONT = { A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100', G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111', M: '101111111101101',
  N: '110101101101101', O: '010101101101010', P: '110101110100100', Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010', U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010', Z: '111001010100111',
  0: '111101101101111', 1: '010110010010111', 2: '110001010100111', 3: '110001010001110', 4: '101101111001001', 5: '111100110001110', 6: '011100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001110',
  ' ': '000000000000000', '!': '010010010000010', '?': '110001010000010', '.': '000000000000010', ',': '000000000010100', '-': '000000111000000', ':': '000010000010000', "'": '010010000000000', '+': '000010111010000', '<': '001010100010001', '>': '100010001010100', '=': '000111000111000' };
const blockId = s => { const k = snake(s); return k in BLOCKS ? BLOCKS[k] : lookupName(ALL_BLOCKS, k); };

// A finished structure as a list of boxes [id, x1, y1, z1, x2, y2, z2]. (x, z) is the front-center; f is the facing.
function plan(kind, x, y, z, s, h, id, f) {
  const out = [], [fx, fz] = f, px = -fz, pz = fx, half = Math.floor(s / 2);
  // local (u across, v forward/back from the front, w up) -> world box
  const L = (bid, u1, v1, w1, u2, v2, w2) => out.push([bid, x + u1 * px + v1 * fx, y + w1, z + u1 * pz + v1 * fz, x + u2 * px + v2 * fx, y + w2, z + u2 * pz + v2 * fz]);
  if (kind === 'house') {
    const d = Math.max(5, s), w = Math.max(5, s), hh = Math.max(3, Math.min(h, 6)), u = Math.floor(w / 2);
    L(0, -u, -d + 1, 0, u, 0, hh + u);                       // clear the space
    L(B.PLANKS, -u, -d + 1, -1, u, 0, -1);                   // floor
    L(id, -u, -d + 1, 0, u, 0, hh - 1);                      // solid block of walls...
    L(0, -u + 1, -d + 2, 0, u - 1, -1, hh - 1);              // ...hollowed out
    L(B.GLASS, -u, -Math.floor(d / 2), 1, -u, -Math.floor(d / 2), 1); L(B.GLASS, u, -Math.floor(d / 2), 1, u, -Math.floor(d / 2), 1);
    L(B.GLASS, -u, -Math.floor(d / 2) - 1, 1, -u, -Math.floor(d / 2) - 1, 1); L(B.GLASS, u, -Math.floor(d / 2) - 1, 1, u, -Math.floor(d / 2) - 1, 1);
    L(0, 0, 0, 0, 0, 0, 1);                                  // doorway
    for (let i = 0; i <= u; i++) L(B.ROOF_RED ?? B.BRICK, -u + i, -d + 1, hh + i, u - i, 0, hh + i); // stepped roof
    L(B.LANTERN ?? B.GLOW, 0, -Math.floor(d / 2), hh - 1, 0, -Math.floor(d / 2), hh - 1);
  } else if (kind === 'tower') {
    const u = Math.max(1, Math.floor(Math.min(s, 9) / 2)), hh = Math.max(6, h);
    L(id, -u, -2 * u, 0, u, 0, hh); L(0, -u + 1, -2 * u + 1, 0, u - 1, -1, hh); L(B.PLANKS, -u + 1, -2 * u + 1, hh, u - 1, -1, hh);
    for (let i = -u; i <= u; i += 2) { L(id, i, 0, hh + 1, i, 0, hh + 1); L(id, i, -2 * u, hh + 1, i, -2 * u, hh + 1); L(id, -u, -u + i, hh + 1, -u, -u + i, hh + 1); L(id, u, -u + i, hh + 1, u, -u + i, hh + 1); }
    L(0, 0, 0, 0, 0, 0, 1); for (let w = 0; w < hh; w++) L(B.LADDER ?? B.PLANKS, 0, -1, w, 0, -1, w);
    L(B.GLOW, 0, -u, hh + 1, 0, -u, hh + 1);
  } else if (kind === 'pyramid') {
    for (let i = 0; i <= half; i++) L(id, -half + i, -s + 1 + i, i, half - i, -i, i);
  } else if (kind === 'bridge') {
    L(id, -1, 1, -1, 1, s, -1); L(B.FENCE ?? id, -2, 1, 0, -2, s, 0); L(B.FENCE ?? id, 2, 1, 0, 2, s, 0); L(0, -1, 1, 0, 1, s, 3);
    for (let v = 1; v <= s; v += 6) { L(B.LANTERN ?? B.GLOW, -2, v, 1, -2, v, 1); L(B.LANTERN ?? B.GLOW, 2, v, 1, 2, v, 1); }
  } else if (kind === 'wall') {
    L(id, -half, 0, 0, -half + s - 1, 0, h - 1); for (let i = -half; i < -half + s; i += 2) L(id, i, 0, h, i, 0, h);
  } else if (kind === 'platform') {
    L(id, -half, -s + 1, h - 1, half, 0, h - 1); for (const [a, b] of [[-half, 0], [half, 0], [-half, -s + 1], [half, -s + 1]]) L(id, a, b, 0, a, b, h - 2);
    for (let w = 0; w < h - 1; w++) L(B.LADDER ?? B.PLANKS, 0, 1, w, 0, 1, w);
  } else if (kind === 'stairs') {
    for (let i = 0; i < h; i++) { L(id, -1, i, 0, 1, i, i); L(0, -1, i, i + 1, 1, i, i + 3); }
  }
  return out;
}

// The exact recipe for something, from the game's own recipe book.
function recipeText(q) {
  const id = lookupName(ALL_ITEMS, q); if (id == null) return 'no such item or block in the game';
  const nm = v => (Array.isArray(v) ? v.map(nameOf).slice(0, 3).join(' or ') : nameOf(v));
  const out = [];
  for (const r of RECIPES.filter(r => r.out === id)) {
    if (r.shapeless) out.push(`${nameOf(id)} x${r.n} (any arrangement): ${r.items.map(nm).join(' + ')}.`);
    else { const keys = Object.entries(r.key).map(([c, v]) => `${c} = ${nm(v)}`).join(', '); out.push(`${nameOf(id)} x${r.n}, ${r.w}x${r.h} pattern${r.w > 2 || r.h > 2 ? ' (needs a Crafting Table, 3x3)' : ' (fits the 2x2 inventory grid)'}: rows ${r.rows.map(x => '[' + x.replace(/ /g, '.') + ']').join(' ')} where ${keys} (. = empty). Ingredients: ${ingredients(r).map(([o, n]) => `${n} ${nm(o)}`).join(', ')}.`); }
  }
  for (const [from, to] of SMELT) if (to === id) out.push(`Smelt ${nameOf(from)} in a Furnace (with coal, wood or rocket fuel as fuel) to get ${nameOf(id)}.`);
  const uses = RECIPES.filter(r => (r.shapeless ? r.items : Object.values(r.key)).some(v => v.includes(id))).map(r => nameOf(r.out));
  const smeltsTo = SMELT.get(id);
  if (!out.length) out.push(`${nameOf(id)} has no recipe: it is found, mined, dropped by creatures, looted from treasure chests or given by NPCs.`);
  if (uses.length) out.push(`Used to craft: ${[...new Set(uses)].slice(0, 14).join(', ')}.`);
  if (smeltsTo) out.push(`Smelts into ${nameOf(smeltsTo)}.`);
  return out.join('\n');
}

// Every action a character can take. strict + additionalProperties:false so inputs always match the schema.
// The API allows at most 20 strict tools, so the simplest ones skip it (exec checks their inputs anyway).
const LOOSE = new Set(['fetch_player', 'fight_boss', 'build_blueprint', 'save_blueprint', 'sense_blocks', 'find_blocks', 'see_player', 'repair_area', 'do_objective', 'look', 'scan_area', 'look_around', 'go_home', 'wait', 'remember', 'emote', 'look_at', 'ride_ship', 'create_dimension', 'portal_player']);
const obj = (props, desc) => ({ type: 'object', properties: props, required: Object.keys(props), additionalProperties: false, ...(desc ? { description: desc } : {}) });
const num = d => ({ type: 'number', description: d }), str = d => ({ type: 'string', description: d }), en = (vals, d) => ({ type: 'string', enum: vals, description: d });
const TOOLS = [
  { name: 'say', description: 'Say something out loud (speech bubble). Everyone nearby hears it.', input_schema: obj({ text: str('What you say. Short, in character.') }) },
  { name: 'walk_to', description: 'Walk to a spot. Returns when you arrive, get stuck, or give up.', input_schema: obj({ x: num('x'), z: num('z'), run: { type: 'boolean', description: 'Run instead of walk.' } }) },
  { name: 'go_to', description: 'Walk up to someone or something: "player", "rick", "morty", or a creature id from the observation.', input_schema: obj({ target: str('Who to go to.'), run: { type: 'boolean', description: 'Run.' } }) },
  { name: 'follow', description: 'Follow someone around for a while. Returns when the time is up.', input_schema: obj({ target: str('"player", "rick", "morty" or a creature id.'), seconds: num('How long, 2 to 30.') }) },
  { name: 'look_at', description: 'Turn to face someone or something.', input_schema: obj({ target: str('"player", "rick", "morty" or a creature id.') }) },
  { name: 'emote', description: 'Body language.', input_schema: obj({ kind: en(EMOTES, 'Which gesture.') }) },
  { name: 'portal_jump', description: 'Shoot a portal and step through it to another spot nearby (instant travel, up to 80 blocks).', input_schema: obj({ x: num('x'), z: num('z') }) },
  { name: 'portal_player', description: 'Open a portal under the player and send them to another world without you. (take_player_to does more.) Only if they want to go.', input_schema: obj({ destination: str(Object.entries(PLACES).map(([k, v]) => `${k}: ${v}`).join('; ') + '; or the id or name of a dimension you made') }) },
  { name: 'give_player', description: 'Hand the player any block or item in the game from your stash (tools like diamond_pickaxe, food, materials, rocket_fuel, building blocks...). You can also hand over a spare portal_gun: right-click shoots a green portal onto any wall or ground, sneak + right-click picks where it goes (two linked portals here, or a portal to Earth, Junkhalo or any planet). Short cooldown. Boss trophies can only be earned.', input_schema: obj({ item: str('Item or block name, e.g. "iron_sword", "rocket_fuel", "oak_planks", "torch", "golden_apple".'), count: num('How many, 1 to 64.') }) },
  { name: 'place_blocks', description: 'Fill a box of blocks between two corners (inclusive), e.g. walls, floors, towers, statues. Up to 400 blocks per call, within 48 blocks of you. Use "air" to clear or dig. Never fills the space the player is standing in.', input_schema: obj({ block: str('Any block name in the game, e.g. "stone_bricks", "glass", "oak_planks", "glow", "air".'), x1: num('x1'), y1: num('y1'), z1: num('z1'), x2: num('x2'), y2: num('y2'), z2: num('z2') }) },
  { name: 'build', description: 'Build a whole finished structure in one go at a spot on the ground (x, z is its front-center / start). house: walls, floor, roof, windows, door. tower: tall square tower with battlements. pyramid. bridge: goes forward in the facing direction (over water or gaps) at the start ground height. wall. platform: a floor raised to height. stairs: climb height blocks in the facing direction.', input_schema: obj({ kind: en(BUILDS, 'What to build.'), x: num('x'), z: num('z'), size: num('Width (house/tower/pyramid/platform 3 to 21) or length (bridge/wall 3 to 48).'), height: num('Height (walls/tower/stairs/platform), 2 to 30.'), block: str('Main block, e.g. "stone_bricks", "oak_planks", "sandstone", "bricks".'), facing: en(Object.keys(FACING), 'Which way the door / bridge / stairs face.') }) },
  { name: 'take_player_to', description: 'Open a portal and bring the player somewhere: a real place in their Earth world (found for them), another planet, or back home. bring: "me" (you come along and follow them), "both" (Rick and Morty come), "nobody".', input_schema: obj({ place: en(Object.keys(TRAVEL), Object.entries(TRAVEL).map(([k, v]) => `${k}: ${v}`).join('; ')), bring: en(['me', 'both', 'nobody'], 'Who of you two comes along and keeps following that player (single-player and multiplayer). Otherwise you stay home on Junkhalo.'), who: en(['player', 'everyone'], 'Move just the player you are talking to, or every player (multiplayer).') }) },
  { name: 'find_place', description: "Find the nearest place of a kind in the player's Earth world: its coordinates, distance and compass direction from the player. Use it to give directions.", input_schema: obj({ place: en(Object.keys(EARTH_SPOTS), 'What to find.') }) },
  { name: 'go_home', description: "Portal yourself back home to your garage on Junkhalo (stop travelling with the player).", input_schema: obj({}) },
  { name: 'game_guide', description: "Read a page of the game's official guide (exact controls, hero powers, journey steps, bosses, survival, villagers, secrets).", input_schema: obj({ topic: en(GUIDE_TOPICS, 'Which page.') }) },
  { name: 'how_to_craft', description: 'Look up the exact recipe (crafting grid pattern) or smelting for any block or item, and what it is used in.', input_schema: obj({ item: str('Item or block name, e.g. "furnace", "diamond_pickaxe", "rocket_fuel", "glass".') }) },
  { name: 'spawn_creature', description: 'Create creatures next to you with science. shade and thornback are hostile monsters; wolf and bear can be dangerous.', input_schema: obj({ kind: en(CREATURES, 'Creature type.'), count: num('1 to 3.') }) },
  { name: 'attack', description: 'Run at a creature (by id) or a player (by name) and hit it. Players are fair game when a player asks you to go after someone (friends fight for fun here; in Creative it only knocks them back). Never your partner.', input_schema: obj({ target: str('Creature id from the observation, or a player name.') }) },
  { name: 'heal_player', description: 'Zap the player with a healing ray.', input_schema: obj({ amount: num('Hearts of health to restore, 1 to 10.') }) },
  { name: 'launch_player', description: 'Gadget that throws the player up into the air (harmless here; low gravity). For fun or to get them somewhere high.', input_schema: obj({ power: num('1 (hop) to 3 (big launch).') }) },
  { name: 'science_fx', description: 'Visual and sound effect around you or a target: sparks, smoke, portal swirl, a fake harmless explosion, or lightning.', input_schema: obj({ kind: en(['sparks', 'smoke', 'portal', 'boom', 'lightning'], 'Effect.'), target: str('"self", "player", "rick", "morty" or a creature id.') }) },
  { name: 'scan_area', description: 'See the blocks from above: a top-down grid of the highest block in each column around a spot (its height and type). Use it to check a build or plan around terrain.', input_schema: obj({ x: num('Center x.'), z: num('Center z.'), radius: num('1 to 10.') }) },
  { name: 'run_commands', description: `Run a script of game commands, one per line, all at once: your live-coding console for building, terraforming, pranks and big effects (much faster than place_blocks). Up to 300 lines and 30000 blocks per call. Coordinates are numbers, or ~ for your own spot (~3 = 3 blocks +x/+y/+z from you) or ^ for the player's spot (^-2) or @ for the origin set by an "origin x y z" line, and can be math like 10+5*2. "repeat N <command>" runs it N times with {i} = 0..N-1 inside, e.g. "repeat 8 setblock ~{i*2} ~ ~5 gold_block". Commands:
setblock x y z block | fill x1 y1 z1 x2 y2 z2 block [hollow|outline|keep] | clear x1 y1 z1 x2 y2 z2 | replace x1 y1 z1 x2 y2 z2 from_block to_block
sphere x y z radius block [hollow] | cylinder x y z radius height block [hollow] | line x1 y1 z1 x2 y2 z2 block | pyramid x y z size block
getblock x y z | ground x z (height of the top block) | count x1 y1 z1 x2 y2 z2 block
give item [count] (to the player) | summon creature [count] [x z] | heal hearts | launch power(1-3) | tp x y z (moves the player)
time day|noon|night|midnight|0-1 | fx sparks|smoke|portal|boom|heal x y z | say text | wait seconds (max 10)
clone x1 y1 z1 x2 y2 z2 dx dy dz [rotate 90|180|270] [mirror] [air] (copy a region; dx dy dz = new min corner) | walls x1 z1 x2 z2 y height block
flatten x z radius [y] [block] (level the ground for a build) | hill x z radius height [block] | paint x z radius block (recolor the ground top) | scatter x z radius count block
tree x z [oak|pine] [size 1-4] | spiral x y z radius height block (spiral stairs) | text x y z "WORDS" block [x|z] (giant letters) | explode x y z radius
let name = math (or: let h = ground x z), then use $name anywhere | goto x z (you portal-hop there) | origin x y z (sets @)
Up to 500 lines (repeats expand to 4000) and 80000 blocks per call. Blocks already right are skipped. Every line returns a short result; errors don't stop the rest.
Build smart: flatten first, build the shell with fill/walls/cylinder, then details (windows, doors, lights, decor), reuse parts with clone, and check the picture you get after.`, input_schema: obj({ commands: { type: 'array', items: { type: 'string' }, description: 'The command lines, in order.' } }) },
  { name: 'ride_ship', description: 'Pick the player up in your flying saucer-car and fly them somewhere yourself: the ship bursts out of a portal next to them, they sit in the passenger seat and watch the whole flight (other worlds: you fly through a portal on the way). You drive; they hop out when you land. place: any take_player_to place (village, henge, citadel, garage, moon, c137...), the id or name of a dimension you made, or "coords" with x and z in the player\'s current world.', input_schema: { type: 'object', properties: { place: str('Where to fly them.'), x: num('x, only with place "coords".'), z: num('z, only with place "coords".') }, required: ['place'] } },
  { name: 'create_dimension', description: 'Invent and create a brand-new dimension with science: it exists for everyone in this game from now on (and shows up on every portal gun). You choose its terrain, ground blocks, sky colour, light, gravity, a sea, and one feature scattered around. Then bring the player there with take_player: "portal" (instantly) or "ship" (you fly them in your ship), or "no".', input_schema: { type: 'object', properties: {
    name: str('Its name, e.g. "Pickle Dimension", "Dimension Q-42".'),
    terrain: en(TERRAINS, 'Shape of the land.'), scale: num('How extreme the terrain is, 0.3 (gentle) to 3 (wild). Default 1.'),
    top_block: str('Surface block name (any block in the game, e.g. "grass", "sand", "snow", "moon_dust", "red_wool", "glass", "obsidian").'),
    under_block: str('Block under the surface.'), deep_block: str('Deep rock block.'),
    sky_color: str('Sky colour as #rrggbb.'), brightness: num('Daylight, 0.25 (dim) to 1.4 (blinding). Default 1.'),
    gravity: num('Gravity, 0.15 (floaty) to 2 (heavy). Earth is 1.'), sea: { type: 'boolean', description: 'Fill the low land with water.' },
    feature: en(FEATURES, 'What is dotted around the land.'), feature_block: str('Main block of the feature (trunks, crystals, pillars, stems, boulders, arches).'),
    feature_block2: str('Second block (leaves, pillar caps, mushroom caps).'), density: num('How many features, 0 to 1.'),
    hello: str('One short line shown when someone arrives.'), take_player: en(['no', 'portal', 'ship'], 'Bring the player there now?') }, required: ['name', 'terrain', 'top_block', 'sky_color', 'feature'] } },
  { name: 'build_blueprint', description: 'Your builder: build a whole ready-made structure from your blueprint library in ONE call (the fastest way to build). It sits on the ground at (x, z). Optional block swaps the main material. Library: ' + Object.entries(BLUEPRINTS).map(([k, v]) => `${k} (${v.about})`).join('; ') + '. Plus any you saved with save_blueprint.', input_schema: { type: 'object', properties: { name: str('Blueprint name'), x: num('x of its center'), z: num('z of its center'), block: str('Optional main block, e.g. "brick", "glass", "crystal"') }, required: ['name', 'x', 'z'], additionalProperties: false } },
  { name: 'save_blueprint', description: 'Save your own blueprint (a run_commands script) to reuse with build_blueprint, for you, your partner and the player. Write coordinates with @ = the build spot (one block above the ground at its center), e.g. "fill @-3 @ @-3 @3 @4 @3 brick hollow". Use {B} for the main block if you want it swappable.', input_schema: { type: 'object', properties: { name: str('Short name, letters/numbers/_'), about: str('One line: what it is'), commands: { type: 'array', items: { type: 'string' }, description: 'The command lines' } }, required: ['name', 'commands'], additionalProperties: false } },
  { name: 'sense_blocks', description: 'Sense every block in a box around a spot, layer by layer (top down) with a letter per block and counts: exact knowledge of terrain, buildings, caves, water and what is broken. Use before building or repairing.', input_schema: { type: 'object', properties: { x: num('Center x'), y: num('Center y (usually the ground height or your feet)'), z: num('Center z'), radius: num('1 to 8 (box is 2r+1 wide)'), height: num('How many layers above y to include, 1 to 24 (3 below are always included)') }, required: ['x', 'y', 'z'], additionalProperties: false } },
  { name: 'find_blocks', description: 'Find the nearest blocks of a type around you (ores, chests, water, lava, glow, any block) with exact coordinates.', input_schema: { type: 'object', properties: { block: str('Block name'), radius: num('4 to 48 blocks') }, required: ['block'], additionalProperties: false } },
  { name: 'see_player', description: 'Look closely at a player: a photo of them from the front, their skin texture up close, and their hero and gear. Use it whenever someone asks how they look, who they look like, what they are wearing, or you want to describe them.', input_schema: { type: 'object', properties: { target: str('"player" (the one talking to you) or a player name') }, additionalProperties: false } },
  { name: 'repair_area', description: 'Repair anything broken: put every block in a circle back exactly the way the world originally built it (altars, henges, temples, village houses, the citadel, terrain). Player builds inside the circle are undone too, so keep the radius tight.', input_schema: { type: 'object', properties: { x: num('Center x'), z: num('Center z'), radius: num('Radius in blocks, 2 to 32 (12 is a good size for an altar or henge)') }, required: ['x', 'z'], additionalProperties: false } },
  { name: 'fetch_player', description: 'Go get another player: you portal over to them (in any world), talk to them, then bring them through a portal to whoever asked (to "me"), or just deliver your message and stay (to "stay"). Use for "go get my friend", "bring X here", "tell X to come", "go say hi to the new guy".', input_schema: obj({ target: str('Their name, or "newest" for whoever joined last (use it when they just say "my friend" and it\'s unclear)'), to: en(['me', 'stay'], '"me" = bring them back to the player who asked you; "stay" = only talk to them'), message: str('What you say to them when you get there, in character (empty = a default line)') }) },
  { name: 'do_objective', description: "Help with the player's current Journey step, at the level they need: 'hint' = one clue from you (returns what to hint at; nothing moves), 'lead' = walk there on foot in front of them, 'take' = portal them there and point out the spot, 'show' = take them there and show them how while THEY do it (backing them up in fights), 'do' = you do the step yourself (only when they clearly asked you to). Start low and go up a level each time they ask again. Pauses if the player talks to you.", input_schema: { type: 'object', properties: { mode: { type: 'string', enum: ['hint', 'lead', 'take', 'show', 'do'], description: "How much to help: hint < lead < take < show < do" }, all: { type: 'boolean', description: "Only with mode 'do' or 'show': keep going step after step (\"do every quest\")" }, stop_before: { type: 'string', description: 'Optional step id to stop before: village, talk, crash, zorp, henge, golem, hive, queen, rally, shards, citadel, doom, moon' } }, required: ['mode'], additionalProperties: false } },
  { name: 'fight_boss', description: 'Fight the boss near the player alongside them, you and your partner, with your signature moves (Doom: his pylons first). Runs in the background until it is down; you can keep talking meanwhile. stop: true to stop fighting.', input_schema: { type: 'object', properties: { stop: { type: 'boolean', description: 'Stop fighting' } }, additionalProperties: false } },
  { name: 'look_around', description: 'Get a fresh observation of everything around you right now.', input_schema: obj({}) },
  { name: 'look', description: 'SEE with your own eyes: a real picture of what is in front of you right now, or toward someone or a spot. Use it to understand your surroundings (terrain, buildings, water, creatures, where the player is) and to check how your builds really look. Pictures cost a little, so look when it helps you decide.', input_schema: { type: 'object', properties: { target: str('Optional: "player", "rick", "morty", a player name or a creature id to look toward.'), x: num('Optional spot to look at: x'), y: num('y'), z: num('z'), from_above: { type: 'boolean', description: 'View it from up high (about 14 blocks back and 10 up) instead of from your eyes: good for checking a whole build.' } }, additionalProperties: false } },
  { name: 'wait', description: 'Do nothing for a bit (let something happen, wait for the player).', input_schema: obj({ seconds: num('1 to 15.') }) },
  { name: 'remember', description: 'Save a short note to your long-term memory (things about the player, promises, what you built). You see these notes in later conversations.', input_schema: obj({ note: str('The note.') }) },
].map(t => ({ ...t, strict: !LOOSE.has(t.name) }));

const pick = a => a[Math.floor(Math.random() * a.length)];
// A player asking for a big or custom build (then the turn runs on Opus).
const BIG_BUILD = /\b(build|built|construct|make (me |us )?(a|an|some)|castle|statue|mansion|base|fortress|palace|temple|spaceship|rocket|replica|skyscraper|city|town|arena|maze|monument|design)\b/i;
// Thinking blocks are only valid for the model that wrote them: drop them when the model changes.
const stripThinking = msgs => msgs.map(m => (m.role === 'assistant' && Array.isArray(m.content) ? { ...m, content: m.content.filter(b => b.type !== 'thinking' && b.type !== 'redacted_thinking') } : m)).map(m => (m.role === 'assistant' && Array.isArray(m.content) && !m.content.length ? { ...m, content: [{ type: 'text', text: '...' }] } : m));
const clamp = (v, a, b) => Math.max(a, Math.min(b, +v || 0));
const sleep = ms => new Promise(r => setTimeout(r, ms));
// Keep the newest 2 pictures in the conversation; older ones become a short note.
const dropOldPictures = msgs => { let keep = 3;
  for (let i = msgs.length - 1; i >= 0; i--) { const m = msgs[i]; if (m.role !== 'user' || !Array.isArray(m.content)) continue;
    for (let j = m.content.length - 1; j >= 0; j--) { const b = m.content[j];
      if (b.type === 'image') { if (keep > 0) keep--; else m.content[j] = { type: 'text', text: '[an older picture]' }; }
      else if (b.type === 'tool_result' && Array.isArray(b.content) && b.content.some(x => x.type === 'image')) { if (keep > 0) keep--; else b.content = b.content.map(x => x.type === 'image' ? { type: 'text', text: '[an older picture]' } : x); } } }
  return msgs; };

// Offline lines (no key): their own words, short.
// Scripted back-and-forth for when there's no Claude: [starter, reply].
const BANTER = {
  rick: [['Morty, stop touching the console.', 'I-I wasn\'t! ...Okay, I was a little.'], ['Morty, hand me the thing.', 'W-which thing, Rick? There are like forty things!'], ['*burp* Morty, we\'re going somewhere dangerous later.', 'Aw geez, can it be somewhere NOT dangerous for once?']],
  morty: [['R-Rick, is the car supposed to be humming?', 'It\'s idling, Morty. Like you, but useful.'], ['Rick, d-do you ever just relax?', 'Relaxing is for people without a portal gun, Morty.'], ['I think the player likes us, Rick!', '*burp* Everyone likes me, Morty. You\'re a plus-one.']],
};
const IDLE = {
  rick: ['*burp* Don\'t touch anything. Especially the glowing stuff.', 'I built a portal gun out of a toaster once. Twice, actually.', 'Science isn\'t magic. It\'s magic I bothered to understand.', 'Morty! Hand me the... no, the OTHER thing.', 'This planet\'s boring. That\'s exactly why I like it.', '*tinkering* If this explodes, it was Morty\'s idea.'],
  morty: ['Oh geez, R-Rick, is that thing supposed to be smoking?', 'I-I just want ONE normal day.', 'Aw man, I stepped in something glowy again.', 'R-Rick, there\'s a person here! Be nice for once!', 'Do you think the car is s-safe to fly? Like, actually safe?'],
};
const REPLY = {
  rick: ['Fascinating. Truly. *burp* Anyway.', 'You want my opinion? Pass.', 'That\'s the dumbest smart thing I\'ve heard all week.', 'Sure, kid. Science will handle it. Eventually.'],
  morty: ['Oh, uh, y-yeah! Totally!', 'I-I don\'t know, you should probably ask Rick.', 'Wow, okay, that\'s... a lot.', 'Haha, yeah. Wait, are you serious?'],
};

const CONVO = 'blockhaven_rm_convo_';
// Numbers in run_commands: plain arithmetic only (digits, + - * / % . and parentheses), nothing else gets evaluated.
function evalNum(e) { e = String(e).trim(); if (!/^[-+*/%().\d\s]+$/.test(e)) return NaN; try { const v = Function('"use strict";return (' + e + ')')(); return typeof v === 'number' ? v : NaN; } catch { return NaN; } }
// Keep the last part of a conversation (about max messages), cut where a fresh turn starts so tool calls stay paired.
function trimConvo(msgs, max = 60) {
  let l = Array.isArray(msgs) ? msgs : [];
  while (l.length && l[l.length - 1].role === 'assistant' && Array.isArray(l[l.length - 1].content) && l[l.length - 1].content.some(b => b.type === 'tool_use')) l = l.slice(0, -1);
  if (l.length <= max) return l;
  for (let i = l.length - max; i < l.length; i++) { const c = l[i].content; if (l[i].role === 'user' && (typeof c === 'string' || (Array.isArray(c) && !c.some(b => b.type === 'tool_result')))) return l.slice(i); }
  return [];
}
class Agent {
  constructor(sys, id) {
    this.sys = sys; this.id = id; this.name = id === 'rick' ? 'Rick' : 'Morty';
    this.focus = 'me'; // which player "the player" means: whoever talked to you last (multiplayer)
    this.messages = sys.loadConvo(id); this.inbox = []; this.busy = false; this.nextT = 4 + Math.random() * 4; this.giveCD = 0; this.healCD = 0; this.offT = 3 + Math.random() * 5;
  }
  get ctx() { return this.sys.ctx; }
  // Someone talked to you mid-task: drop the walking/following/waiting so you can answer right away.
  interrupt(who) { this.cut = true; this.leadTok = (this.leadTok || 0) + 1; const m = this.mob(); if (m && m.cmd && !m.cmd.done) m.cmd.done = `interrupted: ${who} is talking to you`; }
  mob() { return this.sys.runs(this.id) ? this.ctx.findMob(this.id) : null; } // elsewhere you only see a copy
  other() { return this.sys.agents[this.id === 'rick' ? 'morty' : 'rick']; }
  hear(from, text, direct) { if (direct && !/^\[|^\(event/.test(from)) this.lastAsk = { text: String(text), t: performance.now() }; this.inbox.push({ from, text, direct }); if (this.inbox.length > 12) this.inbox.shift(); }
  drain() { const l = this.inbox.splice(0); return l.length ? l.map(h => `${h.from} said${h.direct ? ' to you' : ''}: "${h.text}"`).join('\n') : ''; }
  speak(text) {
    const m = this.mob(); if (!m) return;
    text = String(text).slice(0, 240); m.talkT = 1.5 + text.length * 0.04;
    this.ctx.say(m, text); this.ctx.netSay(m.id, text); this.sys.log(this.name, text, true);
    const o = this.other(); if (o && o.mob() && o.mob().pos.distanceTo(m.pos) < 24) o.hear(this.name, text, false);
    this.ctx.tone(this.id === 'rick' ? 150 : 260, 0.05, 'square', 0.02);
    // Talking to your partner (banter, or naming them) gets a reply from them, a few lines at most.
    const S = this.sys, mine = this.other() && this.other().name;
    if (o && S.live && o.mob() && !o.busy && !o.wake && (this.banterTurn || new RegExp('^\\W*(\\*burp\\*\\s*)?' + mine + '\\b|\\b' + mine + '[.!?]*$', 'i').test(text.trim()))) {
      if (!this.banterTurn) S.banterLeft = 2;
      if (S.banterLeft-- > 0) o.wake = `banter: ${this.name} just said "${text}" to you. Answer with one quick in-character say line, then end your turn.`;
    }
  }
  // The player you're dealing with: the one who talked to you last, else the nearest one.
  fp() {
    const ps = this.sys.players(), m = this.mob(); if (!ps.length) return null;
    const f = ps.find(p => p.id === this.focus); if (f) return f;
    return m ? ps.reduce((a, b) => (a.pos.distanceTo(m.pos) <= b.pos.distanceTo(m.pos) ? a : b)) : ps[0];
  }
  // Who/what does a target string mean?
  // A real picture for Claude: from my eyes toward a spot, or from a vantage point above it (to check a build).
  picture(at, above, note = '') {
    const m = this.mob(), ctx = this.ctx; if (!m || !ctx.view) return null;
    const eye = { x: m.pos.x, y: m.pos.y + 1.6, z: m.pos.z };
    if (!at) at = { x: m.pos.x - Math.sin(m.yaw || 0) * 10, y: eye.y - 0.5, z: m.pos.z - Math.cos(m.yaw || 0) * 10 };
    let from = eye;
    if (above) { let dx = eye.x - at.x, dz = eye.z - at.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d; from = { x: at.x + dx * 14, y: at.y + 10, z: at.z + dz * 14 }; }
    else if (Math.hypot(at.x - eye.x, at.z - eye.z) > 0.5) m.yaw = Math.atan2(-(at.x - eye.x), -(at.z - eye.z)); // turn to look
    const data = ctx.view(from, at, above ? null : m); if (!data) return null;
    const f = v => Math.round(v);
    return [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } },
      { type: 'text', text: `${note}What you see${above ? ' from above' : ''}: from (${f(from.x)}, ${f(from.y)}, ${f(from.z)}) looking at (${f(at.x)}, ${f(at.y)}, ${f(at.z)}).` }];
  }
  resolve(t) {
    t = String(t || '').toLowerCase().replace(/^#/, '');
    if (t === 'player' || t === 'you' || t === 'self_player') return this.fp();
    const named = this.sys.players().find(p => p.name.toLowerCase() === t) || this.sys.players().find(p => p.name.toLowerCase().startsWith(t) && t.length > 2); if (named) return named;
    if (t === 'rick' || t === 'morty') return this.ctx.findMob(t);
    if (t === 'self' || t === this.id) return this.mob();
    const n = parseInt(t.replace(/\D/g, ''), 10); return Number.isFinite(n) ? this.ctx.mobById(n) : null;
  }
  observe(reason) {
    const m = this.mob(), o = this.other() && this.other().mob(), f = v => v.toFixed(0);
    const at = e => `(${f(e.pos.x)}, ${f(e.pos.y)}, ${f(e.pos.z)})`;
    const L = [`[${reason}]`, `You are ${this.name} at ${at(m)}${m.cmd && !m.cmd.done ? `, busy: ${m.cmd.kind}` : ''}.`];
    L.push(`World: ${this.ctx.dimName()}${this.sys.home() ? ' (home)' : ', travelling with the player'}.`);
    const ps = this.sys.players(), fp = this.fp();
    if (fp) {
      L.push(`The player you're dealing with ("the player" in your tools) is "${fp.name}" at ${at(fp)}, ${f(fp.pos.distanceTo(m.pos))} blocks from you${fp.health != null ? `, health ${Math.round(fp.health)}/20` : ''}, game mode ${this.ctx.mode()}.`);
      L.push(this.ctx.playerInfo(fp.id));
      const ev = this.ctx.everyone ? this.ctx.everyone() : []; if (ev.length > 1) { const now = performance.now(); L.push('Everyone online (newest last): ' + ev.slice().sort((x, y) => x.joinedAt - y.joinedAt).map(q => `"${q.name}"${q.id === fp.id ? ' (talking to you)' : ''} in ${q.world || '?'}${q.world === this.ctx.dim() && q.pos ? `, ${f(q.pos.distanceTo(m.pos))} blocks from you` : ' (another world)'}${q.joinedAt ? `, joined ${Math.round((now - q.joinedAt) / 1000)}s ago` : ''}`).join('; ') + '.'); }
      const others = ps.filter(q => q !== fp);
      if (others.length) L.push(`Multiplayer: other players here: ${others.map(q => `"${q.name}" at ${at(q)}`).join('; ')}. Use their names as targets; a tool acts on whoever talked to you last.`);
    } else L.push('No player is here right now.');
    if (o) L.push(`${this.id === 'rick' ? 'Morty' : 'Rick'} is at ${at(o)}, ${f(o.pos.distanceTo(m.pos))} blocks away${o.cmd && !o.cmd.done ? `, busy: ${o.cmd.kind}` : ''}.`);
    const cs = this.ctx.creaturesNear(m.pos, 24);
    L.push(cs.length ? 'Creatures nearby: ' + cs.map(c => `${c.type} id ${c.id} at (${f(c.pos.x)}, ${f(c.pos.z)})${c.info.hostile ? ' HOSTILE' : ''}`).join('; ') + '.' : 'No creatures nearby.');
    if (this.acts && this.acts.length) L.push('Your recent actions (newest last):\n' + this.acts.map(x => '- ' + x).join('\n'));
    const h = this.drain(); if (h) L.push('You heard:\n' + h);
    L.push(`(Stay in character as ${STYLE[this.id]}. Your say lines are only ever ${this.name}'s words.)`);
    return L.join('\n');
  }
  pushUser(blocks) {
    const last = this.messages[this.messages.length - 1];
    if (last && last.role === 'user') last.content = [...(typeof last.content === 'string' ? [{ type: 'text', text: last.content }] : last.content), ...blocks];
    else this.messages.push({ role: 'user', content: blocks });
  }
  // One agent turn: observation → Claude → tool calls → results → ... until Claude ends its turn.
  async turn(reason) {
    if (this.busy) return; this.busy = true;
    try {
      if (!this.sys.relay() && !(await this.sys.client())) return;
      this.messages = trimConvo(this.messages); // long talks keep their latest part (memory notes carry over too)
      let obs = this.observe(reason);
      if (!this.messages.length) {
        const mem = this.sys.memory(this.id);
        obs = (mem.length ? 'Your long-term memory notes:\n- ' + mem.join('\n- ') + '\n\n' : '') + (this.sys.recent.length ? 'Recently said around you:\n' + this.sys.recent.slice(-30).join('\n') + '\n\n' : '') + obs;
      }
      // Big build requests get more thinking and more steps.
      const heard = (obs.split('You heard:')[1] || '').split('\n').filter(l => l.includes(' said to you: ')).join(' '), big = BIG_BUILD.test(heard), model = this.sys.modelFor(big);
      this.engaged = !!heard || /talked|called|punched|portaled|waiting/.test(reason); // someone wants something: think it through
      this.sys.effortNow = big ? 'high' : this.engaged ? 'medium' : 'low'; // Haiku: think properly when someone asked for something
      const m0 = this.mob(); if (this.engaged && m0) { this.ctx.say(m0, '💭 ...'); this.ctx.netSay(m0.id, '💭 ...'); } // show they heard you right away
      if (this.lastModel && model !== this.lastModel) this.messages = stripThinking(this.messages); // thinking only carries within one model
      this.lastModel = model;
      this.banterTurn = reason.startsWith('banter');
      this.said = false; this.pushUser([{ type: 'text', text: obs }]);
      { const p = this.fp(), m = this.mob(); if (p && m && p.pos.distanceTo(m.pos) < 48) { const pic = this.picture({ x: p.pos.x, y: p.pos.y + 1, z: p.pos.z }, false, 'Live view: '); if (pic) this.pushUser(pic); } } // they always see what's going on
      for (let i = 0; i < (big ? 16 : 8); i++) {
        if (!this.mob() || !this.sys.canCall(this.engaged)) break;
        this.messages = dropOldPictures(this.messages); // only the latest pictures stay (they're big)
        let res; const mm = this.mob(); if (mm && !this.sys.fightJob) mm.pose = 'think'; // hand on chin while Claude thinks
        try { res = await this.sys.call(this.id, this.messages, model, big); }
        catch (e) { if (!/signature|thinking/i.test(String(e && e.message))) throw e; this.messages = stripThinking(this.messages); res = await this.sys.call(this.id, this.messages, model, big); } // history changed: retry once without old thinking
        this.messages.push({ role: 'assistant', content: res.content });
        { const q = this.mob(); if (q && q.pose === 'think') q.pose = ''; }
        if (res.stop_reason !== 'tool_use') {
          const txt = res.content.filter(b => b.type === 'text').map(b => b.text).join(' ').trim();
          if (txt && res.stop_reason !== 'refusal' && !this.said && txt.length < 160) this.speak(txt); // a wrap-up note to itself isn't dialogue
          break;
        }
        const results = [];
        for (const b of res.content) if (b.type === 'tool_use') {
          const POSE = { build: 'build', place_blocks: 'build', fill: 'build', run_commands: 'build', build_blueprint: 'build', repair_area: 'build', attack: 'fight', walk_to: '', take_player_to: 'guide', find_place: 'guide' };
          { const q = this.mob(); if (q && b.name in POSE && !this.sys.fightJob) q.pose = POSE[b.name]; }
          let out; try { out = await this.exec(b.name, b.input || {}); } catch (e) { out = 'error: ' + e.message; }
          { const q = this.mob(); if (q && b.name in POSE && !this.sys.fightJob) q.pose = ''; }
          const I = b.input || {};
          if (b.name === 'run_commands' && this.lastBox && typeof out === 'string') { const q = this.lastBox; this.lastBox = null; const pic = this.picture({ x: (q[0] + q[3]) / 2, y: (q[1] + q[4]) / 2, z: (q[2] + q[5]) / 2 }, true, out.slice(0, 1500) + '\n'); if (pic) out = pic; }
          if (['build', 'place_blocks', 'repair_area', 'build_blueprint'].includes(b.name) && typeof out === 'string' && !/^(too|unknown|error|can't|you are|nothing|repairing)/i.test(out)) { // look at what you just built
            const c = b.name === 'build_blueprint' ? { x: +I.x || 0, y: this.ctx.groundY(+I.x || 0, +I.z || 0) + 6, z: +I.z || 0 } : b.name === 'repair_area' ? { x: +I.x || 0, y: this.ctx.groundY(+I.x || 0, +I.z || 0) + 3, z: +I.z || 0 } : b.name === 'build' ? { x: +I.x || 0, y: this.ctx.groundY(+I.x || 0, +I.z || 0) + Math.min(8, (+I.height || 5) / 2), z: +I.z || 0 } : { x: ((+I.x1 || 0) + (+I.x2 || 0)) / 2, y: ((+I.y1 || 0) + (+I.y2 || 0)) / 2, z: ((+I.z1 || 0) + (+I.z2 || 0)) / 2 };
            const pic = this.picture(c, true, out + '\n'); if (pic) out = pic;
          }
          const outTxt = Array.isArray(out) ? out.filter(x => x.type === 'text').map(x => x.text).join(' ') : String(out);
          if (!['look_around', 'look', 'wait', 'scan_area', 'game_guide', 'how_to_craft', 'find_place'].includes(b.name)) { const arg = b.name === 'say' ? `"${String((b.input || {}).text || '').slice(0, 60)}"` : JSON.stringify(b.input || {}).slice(0, 90); (this.acts || (this.acts = [])).push(`${b.name} ${arg} → ${outTxt.slice(0, 90)}`); if (this.acts.length > 8) this.acts.shift(); }
          results.push({ type: 'tool_result', tool_use_id: b.id, content: Array.isArray(out) ? out : String(out) });
        }
        const heard = this.drain(); if (heard) results.push({ type: 'text', text: 'Meanwhile you heard:\n' + heard });
        this.pushUser(results);
      }
    } catch (e) {
      this.messages = []; // a broken exchange can't be continued; start clean next time
      this.sys.fail(e);
    } finally {
      this.busy = false; this.nextT = this.engaged ? 7 + Math.random() * 5 : 15 + Math.random() * 9; this.sys.saveConvo(this); // after helping you they follow up fast
      if (!this.wake && this.inbox.some(h => h.direct)) this.wake = 'the player talked to you while you were busy and is waiting for your answer'; // never leave a question hanging
    }
  }
  // ---- run_commands: a little command language for building and messing with the world live ----
  async runScript(lines, opts = {}) {
    const ctx = this.ctx, P = opts.player || null, m = P ? null : this.mob(); if (!m && !P) return 'you are not here';
    if (!Array.isArray(lines)) lines = String(lines || '').split('\n');
    const flat = [];
    // "repeat N cmd" with {math using i}; repeats nest: repeat 5 repeat 5 setblock ~{i} ~ ~{j} stone (i, j, k).
    const expand = (l, d) => {
      const rp = /^repeat\s+(\d+)\s+(.+)$/i.exec(l); if (!rp || d > 2) { flat.push(l); return; }
      const n = Math.min(+rp[1], 400), v = 'ijk'[d], re = new RegExp(`\\b${v}\\b`, 'g');
      for (let q = 0; q < n && flat.length < 4000; q++) expand(rp[2].replace(/\{([^}]*)\}/g, (all, e) => { if (!e.match(re)) return all; const s = e.replace(re, `(${q})`); return /\b[ijk]\b/.test(s) ? `{${s}}` : String(evalNum(s)); }), d + 1);
    };
    for (const raw of lines.slice(0, 500)) { const l = String(raw).trim(); if (!l || l.startsWith('#') || l.startsWith('//')) continue; expand(l, 0); }
    const me = P ? P.pos : m.pos, pl = P || this.fp(), pp = pl ? pl.pos : me, budget = { n: 80000 }, out = [], vars = {}, bb = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
    let org = { x: me.x, y: me.y, z: me.z }; // @ coordinates: set with an "origin x y z" line (blueprints do)
    const R = 160, cx = Math.floor(me.x), cz = Math.floor(me.z);
    const coord = (t, axis) => {
      t = String(t); const base = t[0] === '~' ? me : t[0] === '^' ? pp : t[0] === '@' ? org : null;
      const v = evalNum(base ? (t.slice(1) || '0') : t); if (!Number.isFinite(v)) throw new Error(`bad number "${t}"`);
      return Math.floor((base ? base[axis] : 0) + v);
    };
    const xyz = (a, i) => [coord(a[i], 'x'), coord(a[i + 1], 'y'), coord(a[i + 2], 'z')];
    const near = (x, z) => { if (Math.abs(x - cx) > R || Math.abs(z - cz) > R) throw new Error(`(${x}, ${z}) is more than ${R} blocks from you`); };
    const blk = s => { const id = blockId(s); if (id === undefined) throw new Error(`unknown block "${s}"`); return id; };
    let placed = 0, since = 0;
    const put = async (x, y, z, id) => {
      if (y < 1 || y > ctx.maxY()) return; if (ctx.getBlock(x, y, z) === id) return; // already right: no work, no network
      if (budget.n-- <= 0) throw new Error('block budget used up for this call');
      if (x < bb[0]) bb[0] = x; if (y < bb[1]) bb[1] = y; if (z < bb[2]) bb[2] = z; if (x > bb[3]) bb[3] = x; if (y > bb[4]) bb[4] = y; if (z > bb[5]) bb[5] = z; // where the work happened (for the picture after)
      ctx.setBlock(x, y, z, id); placed++; if (++since >= 1500) { since = 0; await sleep(16); } // let the game breathe
    };
    const box = async (a, i, fn) => {
      const [x1, y1, z1] = xyz(a, i), [x2, y2, z2] = xyz(a, i + 3);
      const X = [Math.min(x1, x2), Math.max(x1, x2)], Y = [Math.min(y1, y2), Math.max(y1, y2)], Z = [Math.min(z1, z2), Math.max(z1, z2)];
      near(X[0], Z[0]); near(X[1], Z[1]);
      if ((X[1] - X[0] + 1) * (Y[1] - Y[0] + 1) * (Z[1] - Z[0] + 1) > 150000) throw new Error('that box is too big');
      for (let y = Y[0]; y <= Y[1]; y++) for (let x = X[0]; x <= X[1]; x++) for (let z = Z[0]; z <= Z[1]; z++) await fn(x, y, z, x === X[0] || x === X[1] || y === Y[0] || y === Y[1] || z === Z[0] || z === Z[1], X, Y, Z);
    };
    const ground = (x, z) => { const t = ctx.topBlock(x, z); return t ? t.y : 0; };
    for (let line of flat) {
      line = line.replace(/\$([a-z_]\w*)/gi, (all, n) => (n in vars ? String(vars[n]) : all)); // $variables
      const a = line.match(/"[^"]*"|\S+/g) || [], cmd = (a.shift() || '').toLowerCase(), before = placed;
      try {
        let r = 'ok';
        switch (cmd) {
          case 'origin': { const [x, y, z] = xyz(a, 0); org = { x, y, z }; r = `origin ${x} ${y} ${z}`; break; }
          case 'setblock': { const [x, y, z] = xyz(a, 0); near(x, z); await put(x, y, z, blk(a[3])); break; }
          case 'fill': { const id = blk(a[6]), mode = (a[7] || '').toLowerCase();
            await box(a, 0, async (x, y, z, edge) => {
              if (mode === 'hollow') return put(x, y, z, edge ? id : 0);
              if (mode === 'outline' && !edge) return;
              if (mode === 'keep' && ctx.getBlock(x, y, z)) return;
              await put(x, y, z, id);
            }); break; }
          case 'clear': await box(a, 0, (x, y, z) => put(x, y, z, 0)); break;
          case 'replace': { const from = blk(a[6]), to = blk(a[7]); await box(a, 0, async (x, y, z) => { if (ctx.getBlock(x, y, z) === from) await put(x, y, z, to); }); break; }
          case 'count': { const id = blk(a[6]); let n = 0; await box(a, 0, (x, y, z) => { if (ctx.getBlock(x, y, z) === id) n++; }); r = `${n}`; break; }
          case 'sphere': { const [x0, y0, z0] = xyz(a, 0), rad = Math.min(24, Math.max(1, evalNum(a[3]))), id = blk(a[4]), hol = /hollow/i.test(a[5] || ''); near(x0, z0);
            for (let y = -rad; y <= rad; y++) for (let x = -rad; x <= rad; x++) for (let z = -rad; z <= rad; z++) { const d = Math.hypot(x, y, z); if (d <= rad + 0.3 && (!hol || d > rad - 1.2)) await put(x0 + x, y0 + y, z0 + z, id); } break; }
          case 'cylinder': { const [x0, y0, z0] = xyz(a, 0), rad = Math.min(24, Math.max(1, evalNum(a[3]))), h = Math.min(64, Math.max(1, evalNum(a[4]))), id = blk(a[5]), hol = /hollow/i.test(a[6] || ''); near(x0, z0);
            for (let y = 0; y < h; y++) for (let x = -rad; x <= rad; x++) for (let z = -rad; z <= rad; z++) { const d = Math.hypot(x, z); if (d <= rad + 0.3 && (!hol || d > rad - 1.2)) await put(x0 + x, y0 + y, z0 + z, id); } break; }
          case 'line': { const [x1, y1, z1] = xyz(a, 0), [x2, y2, z2] = xyz(a, 3), id = blk(a[6]); near(x1, z1); near(x2, z2); const n = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1), Math.abs(z2 - z1), 1);
            for (let i = 0; i <= n; i++) await put(Math.round(x1 + (x2 - x1) * i / n), Math.round(y1 + (y2 - y1) * i / n), Math.round(z1 + (z2 - z1) * i / n), id); break; }
          case 'pyramid': { const [x0, y0, z0] = xyz(a, 0), s = Math.min(30, Math.max(1, evalNum(a[3]))), id = blk(a[4]); near(x0, z0);
            for (let k = 0; k < s; k++) for (let x = -(s - 1 - k); x <= s - 1 - k; x++) for (let z = -(s - 1 - k); z <= s - 1 - k; z++) await put(x0 + x, y0 + k, z0 + z, id); break; }
          case 'let': case 'var': case 'set': { const n = String(a[0] || ''), e = a.slice(a[1] === '=' ? 2 : 1).join(' '); if (!/^[a-z_]\w*$/i.test(n)) throw new Error('let name = math');
            const v = /^ground\b/i.test(e) ? ground(coord(a[a.length - 2], 'x'), coord(a[a.length - 1], 'z')) : evalNum(e); if (!Number.isFinite(v)) throw new Error(`bad math "${e}"`); vars[n] = v; r = `${n} = ${v}`; break; }
          case 'clone': case 'copy': { // clone x1 y1 z1 x2 y2 z2 dx dy dz [rotate 90|180|270] [mirror] [air]
            const [x1, y1, z1] = xyz(a, 0), [x2, y2, z2] = xyz(a, 3), [dx, dy, dz] = xyz(a, 6), opt = a.slice(9).join(' ').toLowerCase();
            const X = Math.min(x1, x2), Y = Math.min(y1, y2), Z = Math.min(z1, z2), W = Math.abs(x2 - x1) + 1, H = Math.abs(y2 - y1) + 1, D = Math.abs(z2 - z1) + 1;
            if (W * H * D > 150000) throw new Error('that region is too big'); near(X, Z); near(dx, dz);
            const rot = ((+(/rotate\s+(\d+)/.exec(opt) || [])[1] || 0) / 90 | 0) % 4, mir = /mirror/.test(opt), air = /\bair\b|replace/.test(opt), src = new Uint16Array(W * H * D);
            for (let y = 0; y < H; y++) for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) src[(y * D + z) * W + x] = ctx.getBlock(X + x, Y + y, Z + z);
            for (let y = 0; y < H; y++) for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
              const id = src[(y * D + z) * W + x]; if (!id && !air) continue; const mx = mir ? W - 1 - x : x;
              const [rx, rz] = rot === 1 ? [D - 1 - z, mx] : rot === 2 ? [W - 1 - mx, D - 1 - z] : rot === 3 ? [z, W - 1 - mx] : [mx, z];
              await put(dx + rx, dy + y, dz + rz, id);
            } break; }
          case 'flatten': { // flatten x z radius [y] [block]: level ground (fill dips, clear bumps and trees)
            const x0 = coord(a[0], 'x'), z0 = coord(a[1], 'z'), rad = clamp(evalNum(a[2] || '6'), 1, 32); near(x0, z0);
            const hasY = a[3] != null && /^[~^@]?[-+*/%().\d\s]*$/.test(a[3]), y0 = hasY ? coord(a[3], 'y') : ground(x0, z0), tb = hasY ? a[4] : a[3], top = tb ? blk(tb) : ctx.getBlock(x0, ground(x0, z0), z0) || blk('grass');
            for (let x = -rad; x <= rad; x++) for (let z = -rad; z <= rad; z++) { if (x * x + z * z > rad * rad + 0.5) continue; const X = x0 + x, Z = z0 + z;
              for (let y = y0 + 1; y <= Math.min(ctx.maxY(), y0 + 40); y++) if (ctx.getBlock(X, y, Z)) await put(X, y, Z, 0);
              for (let y = ground(X, Z) + 1; y < y0; y++) await put(X, y, Z, blk('dirt')); await put(X, y0, Z, top); } break; }
          case 'hill': { // hill x z radius height [block]: a rounded hill or mound
            const x0 = coord(a[0], 'x'), z0 = coord(a[1], 'z'), rad = clamp(evalNum(a[2] || '8'), 2, 32), h = clamp(evalNum(a[3] || '6'), 1, 40), id = a[4] ? blk(a[4]) : blk('grass'); near(x0, z0);
            for (let x = -rad; x <= rad; x++) for (let z = -rad; z <= rad; z++) { const d2 = (x * x + z * z) / (rad * rad); if (d2 > 1) continue; const X = x0 + x, Z = z0 + z, g = ground(X, Z), t = Math.round(h * (1 - d2));
              for (let y = g + 1; y <= g + t; y++) await put(X, y, Z, y === g + t ? id : blk('dirt')); } break; }
          case 'paint': { const x0 = coord(a[0], 'x'), z0 = coord(a[1], 'z'), rad = clamp(evalNum(a[2] || '6'), 1, 32), id = blk(a[3]); near(x0, z0); // recolor the top of the ground
            for (let x = -rad; x <= rad; x++) for (let z = -rad; z <= rad; z++) if (x * x + z * z <= rad * rad + 0.5) await put(x0 + x, ground(x0 + x, z0 + z), z0 + z, id); break; }
          case 'scatter': { const x0 = coord(a[0], 'x'), z0 = coord(a[1], 'z'), rad = clamp(evalNum(a[2] || '8'), 1, 32), n = clamp(evalNum(a[3] || '10'), 1, 400), id = blk(a[4]); near(x0, z0); // dot blocks on the ground
            for (let i = 0; i < n; i++) { const t = Math.random() * 6.283, d = Math.sqrt(Math.random()) * rad, X = Math.round(x0 + Math.cos(t) * d), Z = Math.round(z0 + Math.sin(t) * d); await put(X, ground(X, Z) + 1, Z, id); } break; }
          case 'walls': { const x1 = coord(a[0], 'x'), z1 = coord(a[1], 'z'), x2 = coord(a[2], 'x'), z2 = coord(a[3], 'z'), y = coord(a[4], 'y'), h = clamp(evalNum(a[5] || '4'), 1, 60), id = blk(a[6]); near(x1, z1); near(x2, z2);
            const X = [Math.min(x1, x2), Math.max(x1, x2)], Z = [Math.min(z1, z2), Math.max(z1, z2)];
            for (let yy = y; yy < y + h; yy++) { for (let x = X[0]; x <= X[1]; x++) { await put(x, yy, Z[0], id); await put(x, yy, Z[1], id); } for (let z = Z[0]; z <= Z[1]; z++) { await put(X[0], yy, z, id); await put(X[1], yy, z, id); } } break; }
          case 'spiral': { const [x0, y0, z0] = xyz(a, 0), rad = clamp(evalNum(a[3] || '3'), 1, 20), h = clamp(evalNum(a[4] || '10'), 1, 70), id = blk(a[5]); near(x0, z0); // spiral staircase
            for (let s = 0; s < h * 4; s++) { const t = s * Math.PI / 8; await put(Math.round(x0 + Math.cos(t) * rad), y0 + Math.floor(s / 4), Math.round(z0 + Math.sin(t) * rad), id); } break; }
          case 'tree': { const x0 = coord(a[0], 'x'), z0 = coord(a[1], 'z'), kind = String(a[2] || 'oak').toLowerCase(), size = clamp(evalNum(a[3] || '1'), 1, 4), g = ground(x0, z0) + 1, log = blk('log'), lv = blk('leaves'); near(x0, z0);
            const h = Math.round((kind === 'pine' ? 7 : 5) * size);
            if (kind === 'pine') for (let y = 0; y < h; y++) { const r2 = Math.max(0, Math.round((h - y) / 2.5)); if (y > 1) for (let x = -r2; x <= r2; x++) for (let z = -r2; z <= r2; z++) if (Math.abs(x) + Math.abs(z) <= r2) await put(x0 + x, g + y, z0 + z, lv); }
            else { const rr = 1 + size; for (let x = -rr; x <= rr; x++) for (let y = -rr; y <= rr; y++) for (let z = -rr; z <= rr; z++) if (x * x + y * y + z * z <= rr * rr + 1) await put(x0 + x, g + h + y, z0 + z, lv); }
            for (let y = 0; y < h + (kind === 'pine' ? 1 : 0); y++) await put(x0, g + y, z0, log); break; }
          case 'explode': { const [x0, y0, z0] = xyz(a, 0), rad = clamp(evalNum(a[3] || '4'), 1, 12); near(x0, z0); ctx.fxAt(x0, y0, z0, 'boom'); // blast a crater
            for (let y = -rad; y <= rad; y++) for (let x = -rad; x <= rad; x++) for (let z = -rad; z <= rad; z++) if (x * x + y * y + z * z <= rad * rad + Math.random() * rad) await put(x0 + x, y0 + y, z0 + z, 0); break; }
          case 'text': { // text x y z "WORDS" block [x|z]: big block letters
            const [x0, y0, z0] = xyz(a, 0), str = String(a[3] || '').replace(/^"|"$/g, '').toUpperCase().slice(0, 40), id = blk(a[4]), alongZ = /^z$/i.test(a[5] || ''); near(x0, z0);
            let c = 0; for (const ch of str) { const g = FONT[ch] || FONT['?']; for (let row = 0; row < 5; row++) for (let col = 0; col < 3; col++) if (g[row * 3 + col] === '1') await put(alongZ ? x0 : x0 + c + col, y0 + 4 - row, alongZ ? z0 + c + col : z0, id); c += 4; } break; }
          case 'goto': { if (!m) throw new Error('only Rick and Morty can goto'); const x = coord(a[0], 'x'), z = coord(a[1], 'z'); near(x, z); await this.hop(m, x, z, 0); r = `you are at (${Math.round(m.pos.x)}, ${Math.round(m.pos.z)})`; break; }
          case 'getblock': { const [x, y, z] = xyz(a, 0); r = nameOf(ctx.getBlock(x, y, z)) || 'air'; break; }
          case 'ground': { const x = coord(a[0], 'x'), z = coord(a[1], 'z'), t = ctx.topBlock(x, z); r = t ? `top block at y ${t.y} (${nameOf(t.id)}), stand at y ${t.y + 1}` : 'nothing there'; break; }
          case 'give': { if (!pl) throw new Error('no player here'); const id = GIFTS[a[0]] ?? lookupName(ALL_ITEMS, a[0]); if (id == null) throw new Error(`no item "${a[0]}"`); if (ITEMS[id] && ITEMS[id].kind === 'trophy') throw new Error('trophies must be earned');
            if ((budget.g = (budget.g || 0) + 1) > 12) throw new Error('max 12 gives per call'); const n = clamp(Math.round(evalNum(a[1] || '1')), 1, 64); ctx.act(pl.id, 'give', { id, n }); r = `gave ${n} ${nameOf(id)}`; break; }
          case 'summon': case 'spawn': { const k = String(a[0] || '').toLowerCase(); if (!CREATURES.includes(k)) throw new Error(`unknown creature "${k}"`);
            const n = clamp(Math.round(evalNum(a[1] || '1')), 1, 6); if ((budget.s = (budget.s || 0) + n) > 16) throw new Error('max 16 creatures per call');
            for (let i = 0; i < n; i++) { const x = a[2] != null ? coord(a[2], 'x') + Math.random() : me.x + Math.random() * 4 - 2, z = a[3] != null ? coord(a[3], 'z') + Math.random() : me.z + Math.random() * 4 - 2; near(x, z);
              const s = ctx.spawn(k, x, ctx.groundY(Math.floor(x), Math.floor(z)) + 1.05, z); if (s) { this.sys.spawned.push(s); ctx.fxAt(x, s.pos.y + 0.5, z, 'portal'); } }
            r = `summoned ${n} ${k}`; break; }
          case 'heal': { if (!pl) throw new Error('no player here'); const n = clamp(Math.round(evalNum(a[0] || '5')), 1, 10); ctx.act(pl.id, 'heal', { n: n * 2 }); ctx.fxAt(pp.x, pp.y + 1, pp.z, 'heal'); break; }
          case 'launch': { if (!pl) throw new Error('no player here'); const k = clamp(evalNum(a[0] || '2'), 1, 3); ctx.act(pl.id, 'launch', { v: 6 + k * 5 }); ctx.fxAt(pp.x, pp.y, pp.z, 'boom'); break; }
          case 'tp': { if (!pl) throw new Error('no player here'); const [x, y, z] = xyz(a, 0); near(x, z); ctx.act(pl.id, 'tp', { p: [x + 0.5, y, z + 0.5] }); ctx.portalFx(pp.x, pp.y, pp.z); ctx.portalFx(x + 0.5, y, z + 0.5); break; }
          case 'time': { const w = String(a[0] || '').toLowerCase(), t = { day: 0.3, noon: 0.5, night: 0.75, midnight: 0.0 }[w] ?? evalNum(w); if (!Number.isFinite(t)) throw new Error('time is day, noon, night, midnight or 0-1'); ctx.setTime(((t % 1) + 1) % 1); break; }
          case 'fx': { const [x, y, z] = a.length >= 4 ? xyz(a, 1) : [me.x, me.y + 1, me.z]; ctx.fxAt(x, y, z, String(a[0] || 'sparks')); break; }
          case 'say': if (P) { ctx.toast(a.join(' ').replace(/^"|"$/g, '')); break; } this.said = true; this.speak(a.join(' ').replace(/^"|"$/g, '')); await sleep(100); break;
          case 'wait': await sleep(clamp(evalNum(a[0] || '1'), 0.1, 10) * 1000); break;
          default: throw new Error(`unknown command "${cmd}"`);
        }
        if (placed > before) r = `${placed - before} blocks`;
        out.push(`${line.slice(0, 60)} -> ${r}`);
      } catch (e) { out.push(`${line.slice(0, 60)} -> ERROR ${e.message}`); }
      if (!P && !this.mob()) { out.push('(stopped: you left this world)'); break; }
    }
    if (placed && m) { m.react = { kind: 'point', t: 0, dur: 1.2 }; ctx.fxAt(me.x, me.y + 1.2, me.z, 'sparks'); }
    const s = out.length > 40 ? [...out.slice(0, 20), `... ${out.length - 40} more lines ...`, ...out.slice(-20)] : out;
    this.lastBox = placed ? bb : null;
    return `Ran ${flat.length} commands, ${placed} blocks changed.\n` + s.join('\n');
  }
  // Wait for the mob to finish walking/following (or time out).
  async waitCmd(m, cmd, max) {
    m.cmd = cmd; const t0 = performance.now(); let last = m.pos.clone(), lastT = t0;
    while (!cmd.done && performance.now() - t0 < max * 1000) {
      await sleep(120); if (!this.mob()) return 'interrupted';
      // Smarter walking: stuck on a wall or cliff, or taking forever? Portal-hop the rest of the way.
      const now = performance.now();
      if (cmd.kind === 'walk' && !cmd.done && now - lastT > 2000) {
        const moved = m.pos.distanceTo(last), far = Math.hypot(cmd.x - m.pos.x, cmd.z - m.pos.z), stop = cmd.stop || 1.5; last.copy(m.pos); lastT = now;
        if (far > stop + 1 && (moved < 1.2 || (now - t0 > 8000 && far > 10))) { await this.hop(m, cmd.x, cmd.z, stop); cmd.done = 'arrived (portal-hopped past an obstacle)'; }
      }
    }
    if (!cmd.done) cmd.done = 'timed out';
    const r = cmd.done; m.cmd = null; return `${r}. You are now at (${m.pos.x.toFixed(0)}, ${m.pos.z.toFixed(0)}).`;
  }
  // ---- Journey quests, done for real ----
  // Go get another player: portal over, talk to them, bring them back through a portal (or just deliver a message).
  async fetchPlayer(a) {
    const ctx = this.ctx, R = this.id === 'rick', m = this.mob(), req = this.fp(); if (!m) return 'you are not here';
    const all = ctx.everyone(), reqId = req ? req.id : 'me', others = all.filter(q => q.id !== reqId);
    if (!others.length) return 'nobody else is online right now';
    const t = String(a.target || '').toLowerCase().trim();
    let f = others.find(q => q.name.toLowerCase() === t) || (t.length > 2 ? others.find(q => q.name.toLowerCase().includes(t)) : null);
    if (!f) { if (t && !/^(newest|new|latest|friend|my friend|them|him|her|the new guy|player)$/.test(t) && others.length > 1) return `no player called "${a.target}". Online: ${others.map(q => q.name).join(', ')}`; f = others.slice().sort((x, y) => y.joinedAt - x.joinedAt)[0]; }
    const who = req ? req.name : 'Someone', bring = a.to !== 'stay' && req;
    const msg = String(a.message || '').trim() || (bring ? (R ? `Hey ${f.name}. ${who} wants you. Through the portal, chop chop.` : `H-hi ${f.name}! ${who} sent me to get you! Come on, through the portal!`) : (R ? `${f.name}. ${who} says hi. There. Delivered.` : `H-hi ${f.name}! ${who} says hi!`));
    const here = ctx.dim(), dstWorld = req ? ctx.worldOf(req.id) || here : here;
    const near = p => { const a2 = Math.random() * Math.PI * 2; return [p.x + Math.sin(a2) * 2.2, p.y + 0.2, p.z + Math.cos(a2) * 2.2]; };
    m.errand = true; this.errand = true;
    try {
      if (f.world === here && f.pos) { // walk out through one portal, step out of another right next to them
        m.pose = 'guide'; ctx.portalFx(m.pos.x, m.pos.y, m.pos.z); await sleep(400);
        const [x, , z] = near(f.pos); m.pos.set(x, ctx.groundY(Math.floor(x), Math.floor(z)) + 1.05, z); m.vel.set(0, 0, 0); m.cmd = null; ctx.portalIn(m, f.pos);
        for (let i = 0; i < 24 && m.arriving; i++) await sleep(200);
        const fl = ctx.everyone().find(q => q.id === f.id); if (fl && fl.pos) m.yaw = Math.atan2(-(fl.pos.x - m.pos.x), -(fl.pos.z - m.pos.z));
        m.pose = 'talk'; this.speak(msg); await sleep(2800);
        if (!bring) return `went over to ${f.name} and told them: "${msg}"`;
        const now = ctx.everyone(), F = now.find(q => q.id === f.id), Q = now.find(q => q.id === req.id);
        if (!F) return `${f.name} left the game`; if (!Q) return `${who} isn't here any more`;
        if (F.pos) ctx.portalFx(F.pos.x, F.pos.y, F.pos.z);
        ctx.act(f.id, 'goto', { dim: dstWorld, p: near(Q.pos) }); await sleep(700);
        if (dstWorld === here) { ctx.portalFx(m.pos.x, m.pos.y, m.pos.z); await sleep(300); const [bx, , bz] = near(Q.pos); m.pos.set(bx, ctx.groundY(Math.floor(bx), Math.floor(bz)) + 1.05, bz); m.vel.set(0, 0, 0); ctx.portalIn(m, Q.pos); }
        return `went to ${f.name}, told them "${msg}", and brought them through a portal next to ${who}`;
      }
      // they're in another world: call them, then open a portal for them
      ctx.act(f.id, 'note', { text: `📱 ${this.name}: "${msg}"` }); await sleep(2200);
      if (!bring) return `${f.name} is in another world (${f.world || 'unknown'}), so you called them with the message`;
      const Q = ctx.everyone().find(q => q.id === req.id); if (!Q) return `${who} isn't here any more`;
      ctx.act(f.id, 'goto', { dim: dstWorld, p: near(Q.pos) });
      return `${f.name} was in another world; you called them and opened a portal that brings them next to ${who}`;
    } finally { m.errand = false; this.errand = false; const q = this.mob(); if (q && !this.sys.fightJob) q.pose = ''; }
  }
  spotFor(st, pid) { const ctx = this.ctx; if (!st.where || st.where === 'moon' || ctx.playerDim(pid) !== 'earth') return null; return ctx.spotOf(st.where === 'citadel' ? 'citadel' : st.where, pid) || null; }
  dirWords(from, t) { const dx = t.x - from.x, dz = t.z - from.z, d = Math.round(Math.hypot(dx, dz)), a = (Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360; return { d, dir: ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(a / 45) % 8] }; }
  // A clue, not the answer: what to look for and roughly where. The model words it (or the offline brain says it).
  questHint(pid, st, n = 1) {
    const p = this.fp(), t = this.spotFor(st, pid); let where = '';
    if (t && p) { const w = this.dirWords(p.pos, t); where = w.d < 25 ? `They're basically there (${w.d} blocks away).` : `It's about ${w.d} blocks ${w.dir} of them.`; }
    this.hintFacts = { st, where, n };
    return `Current step: "${st.title}". The game's own hint: ${st.hint} ${where} Background for you (don't recite it): ${String(st.guide || '').replace(/<[^>]+>/g, '')}\nThis is hint ${n} for this step. Give ONE short in-character clue with say (${n <= 1 ? 'a nudge: what to look for, not the full answer' : 'more direct: which way, how far, and what to look for'}). Don't move, portal, or do it for them. Then offer, in a few words, to lead them there or show them.`;
  }
  // Walk there on foot in front of the player, waiting when they fall behind; stop at the spot.
  async questLead(pid, st) {
    const ctx = this.ctx, R = this.id === 'rick', t = this.spotFor(st, pid), p0 = this.fp(); if (!this.mob() || !p0) return 'you are not here';
    if (!t) return st.where === 'moon' ? 'Lumen is up in space: you can\'t walk there. Hint how (Rocket Fuel, hold jump) or take them (mode "take").' : 'you can only lead on foot to places on Earth from Earth; offer to portal them there (mode "take") instead';
    const w = this.dirWords(p0.pos, t);
    if (w.d < 14) { this.speak(R ? 'It\'s right here. Look around, genius.' : 'W-we\'re already here! Look around!'); return `they're already at it (${w.d} blocks)`; }
    if (w.d > 260) return `it's ${w.d} blocks ${w.dir}: too far to walk. Offer to portal them there (mode "take").`;
    this.speak(R ? `${w.dir[0].toUpperCase() + w.dir.slice(1)}, about ${w.d} blocks. Follow me and keep up.` : `I-it's this way! About ${w.d} blocks ${w.dir}. Follow me!`);
    let nagT = performance.now(); const t0 = performance.now(), tok = this.leadTok = (this.leadTok || 0) + 1; // a newer job or a chat line ends this walk
    while (performance.now() - t0 < 180000 && !this.cut && this.leadTok === tok) {
      const q = this.fp(), m = this.mob(); if (!q || !m) return 'the player left';
      m.pose = 'guide';
      if (Math.hypot(q.pos.x - t.x, q.pos.z - t.z) < 14) { m.pose = ''; m.yaw = Math.atan2(-(t.x - m.pos.x), -(t.z - m.pos.z)); this.speak(R ? `There. ${st.title.replace(/^Find /, '')}. That's the spot.` : `Th-this is it! We made it!`); return `led them there on foot ("${st.title}"); they're at the spot now. Tell them what to do here only if they ask (or give a hint).`; }
      const gap = Math.hypot(q.pos.x - m.pos.x, q.pos.z - m.pos.z);
      if (gap > 18) { // wait for them
        m.cmd = { kind: 'face', x: q.pos.x, z: q.pos.z };
        if (performance.now() - nagT > 10000) { nagT = performance.now(); this.speak(R ? pick(['This way. THIS way.', 'Keep up, I don\'t have all day.', 'Over here!']) : pick(['O-over here!', 'This way! Follow me!', 'W-wait up, it\'s this way!'])); }
        await sleep(500); continue;
      }
      const dx = t.x - m.pos.x, dz = t.z - m.pos.z, l = Math.hypot(dx, dz) || 1, s = Math.min(9, l);
      await this.waitCmd(m, { kind: 'walk', x: m.pos.x + dx / l * s, z: m.pos.z + dz / l * s, run: gap < 7 }, 5);
    }
    const m = this.mob(); if (m) m.pose = '';
    return this.cut || this.leadTok !== tok ? 'paused while leading them' : 'they stopped following; you waited a while. Ask if they want to be portaled there instead.';
  }
  // A portal straight there, then point out the spot (nothing gets done for them).
  async questTake(pid, st) {
    const ctx = this.ctx, R = this.id === 'rick', p = this.fp(); if (!p) return 'the player is not here';
    const place = st.where === 'moon' ? 'moon' : st.where; if (!place) return 'this step has no place to go to';
    this.speak(R ? 'Portal. In. Now.' : 'H-here, through the portal!'); ctx.portalFx(p.pos.x, p.pos.y, p.pos.z);
    await sleep(700); const r = ctx.act(pid, 'travel', { place }); if (typeof r === 'string' && r.startsWith('error')) return r;
    await sleep(2500);
    const t = this.spotFor(st, pid), m = this.mob(), q = this.fp();
    if (t && m) { await this.waitCmd(m, { kind: 'walk', x: t.x, z: t.z, run: true, stop: 4 }, 10); const mm = this.mob(); if (mm) { mm.react = { kind: 'point', t: 0, dur: 1.8 }; mm.yaw = Math.atan2(-(t.x - mm.pos.x), -(t.z - mm.pos.z)); } }
    this.speak(R ? `${st.hint.split('.')[0]}. Your move.` : `We're here! ${st.hint.split('.')[0]}!`);
    return `portaled them to ${place} and pointed out the spot ("${st.title}"). They do the rest; offer to show them how if they get stuck.`;
  }
  async quest(a) {
    this.leadTok = (this.leadTok || 0) + 1;
    const ctx = this.ctx, S = this.sys, p0 = this.fp(); if (!p0) return 'the player is not here';
    if (['hint', 'lead', 'take'].includes(a.mode)) { // the small kinds of help: this step only, nothing gets ticked for them
      const st = ctx.questStep(p0.id); if (st === null) return 'Their whole Journey is complete!'; if (!st) return "You can't read their Journey right now.";
      this.helped = this.helped || {}; const n = this.helped[st.id] = (this.helped[st.id] || 0) + 1;
      if (a.mode === 'hint') return this.questHint(p0.id, st, n);
      this.cut = false; return a.mode === 'lead' ? this.questLead(p0.id, st) : this.questTake(p0.id, st);
    }
    const pid = p0.id, guide = a.mode === 'guide' || a.mode === 'show', all = !!a.all && !guide ? true : !!a.all, stop = String(a.stop_before || '').toLowerCase().trim(), log = [];
    this.cut = false;
    for (const k of ['rick', 'morty']) S.companions.add(k); S.saveWith(); ctx.spawnSoon && ctx.spawnSoon(); // both come along
    for (let n = 0; n < (all ? 16 : 1); n++) {
      const st = ctx.questStep(pid);
      if (st === null) { log.push('Their whole Journey is complete!'); break; }
      if (!st) { log.push("You can't read their Journey right now."); break; }
      if (stop && (st.id === stop || st.title.toLowerCase().includes(stop))) { log.push(`Stopped before "${st.title}" as asked.`); break; }
      let r; try { r = await this.questStep(pid, st, guide); } catch (e) { r = 'error: ' + e.message; }
      log.push(`${st.title}: ${r}`);
      const m = this.mob(); if (m && !S.fightJob) m.pose = '';
      if (this.cut) { log.push(`PAUSED: the player is talking to you. Answer them now; call do_objective again to carry on (mode "guide" if they want to do it themselves).${S.fightJob ? ' The boss fight is still going: you two keep fighting while you talk.' : ''}`); break; }
      const after = ctx.questStep(pid); if (after && after.id === st.id) break; // not done yet: the line above says why
      if (all) { const nx = ctx.questStep(pid); if (nx) { this.speak(R ? `Next: ${nx.title}.` : `O-okay, next up: ${nx.title}!`); } await sleep(3500); } else await sleep(900);
    }
    return log.join('\n');
  }
  async questStep(pid, st, guide) {
    const ctx = this.ctx, S = this.sys, R = this.id === 'rick';
    const ticked = () => { const c = ctx.questStep(pid); return !c || c.id !== st.id; };
    const waitTick = async sec => { for (let i = 0; i < sec * 5; i++) { if (ticked()) return true; if (this.cut) return false; await sleep(200); } return ticked(); };
    const finish = () => { if (!ticked()) ctx.act(pid, 'journey', { id: st.id }); };
    const line = (r, m) => this.speak(R ? r : m);
    const go = async place => { // portal the player there; Rick and Morty portal in next to them
      const p = this.fp(); if (!p) return 'the player left';
      ctx.portalFx(p.pos.x, p.pos.y, p.pos.z); this.mob() && ctx.move(this.mob(), R ? 'rick_blast' : 'morty_shot'); // fires the portal open
      const r = ctx.act(pid, 'travel', { place }); if (typeof r === 'string' && r.startsWith('error')) return r;
      await sleep(1800);
      for (let i = 0; i < 48 && !this.cut; i++) { const q = this.fp(), m = this.mob(); if (q && m && q.pos.distanceTo(m.pos) < 30 && !m.arriving) break; await sleep(250); }
      return 'ok';
    };
    const near = (kind, r) => { const q = this.fp(), t = ctx.spotOf(kind, pid); return q && t && ctx.playerDim(pid) === 'earth' && Math.hypot(t.x - q.pos.x, t.z - q.pos.z) < r; };
    const walkTo = async (x, z, stop, pose) => { const m = this.mob(); if (!m) return; if (pose) m.pose = pose; await this.waitCmd(m, { kind: 'walk', x, z, run: true, stop }, 14); const q = this.mob(); if (q) q.yaw = Math.atan2(x - q.pos.x, z - q.pos.z); };
    // Fly to the moon
    if (st.id === 'moon') {
      if (guide) { line("Grab Rocket Fuel from Zorp, hold it, hold jump and go straight up. Lumen's the gray one. Don't get lost, I'm not coming for you.", "Okay so you hold the Rocket Fuel and jump and just... keep going up! Lumen's the gray moon!"); return (await waitTick(120)) ? 'they made it to Lumen' : 'waiting for them to fly up to Lumen'; }
      line('Moon. Portal. Go.', "Th-the moon! Here we go!"); const r = await go('moon'); if (r !== 'ok') return r; await waitTick(10); finish(); return 'took them to Lumen';
    }
    // Talk to a villager
    if (st.id === 'talk') {
      if (!near('village', 70)) { line("Villagers live in villages, genius. Portal's open.", "L-let's find some villagers!"); const r = await go('village'); if (r !== 'ok') return r; }
      let v = null;
      for (let i = 0; i < 50 && !v && !this.cut; i++) { const q = this.fp(); if (q) v = ctx.villagers().filter(x => x.pos.distanceTo(q.pos) < 60).sort((x, y) => x.pos.distanceTo(q.pos) - y.pos.distanceTo(q.pos))[0] || null; if (!v) await sleep(200); }
      if (!v) return 'no villagers showed up near them yet';
      const name = ctx.npcName(v);
      await walkTo(v.pos.x, v.pos.z, 2.2, 'guide');
      if (guide) {
        line(`This is ${name}. Click on them and talk. Ask about rumors, ask if they need help. Riveting stuff.`, `This is ${name}! Click on them to talk. Ask if they need help, they're super nice!`);
        return (await waitTick(90)) ? `they talked to ${name}` : `${name} is right there waiting for them to click and talk`;
      }
      const m = this.mob(); if (m) m.pose = 'talk';
      line(`Hey, ${name}. My friend here says hi. Got any rumors? Quests? No? Great talk.`, `H-hi ${name}! This is my friend, they wanted to say hi!`);
      v.talkT = 3; v.lookAt = m; await sleep(1800);
      ctx.say(v, pick(['Oh! Hello there, traveller!', 'Well met! Welcome to our village.', 'Greetings! Strange friends you have...'])); ctx.netSay(v.id, 'Hello there, traveller!');
      await sleep(1500); finish(); return `talked to ${name} for them`;
    }
    // Talk to Zorp at the crash site
    if (st.id === 'zorp') {
      if (!near('crash', 40)) { line("Crash site. Zorp's there. He's... a lot.", "Zorp! Let's go see Zorp!"); const r = await go('crash'); if (r !== 'ok') return r; }
      let z = null; for (let i = 0; i < 30 && !z && !this.cut; i++) { z = ctx.findMob('zorp'); if (!z) await sleep(300); }
      if (z) await walkTo(z.pos.x, z.pos.z, 2.4, 'guide');
      if (guide) { line('Green guy. Click him. He saw Doom shoot his saucer down. Try not to inhale.', "That's Zorp! Click on him, he saw what Doom did!"); return (await waitTick(90)) ? 'they talked to Zorp' : 'Zorp is right there, waiting for them to click and talk'; }
      line('Zorp. Doom. Beam. Spill it.', "H-hey Zorp! What happened to your saucer?");
      if (z) { await sleep(1600); ctx.say(z, 'doom zapped me, demon. he collared the guardians. bad vibes.'); ctx.netSay(z.id, 'doom zapped me, demon.'); }
      await sleep(1500); finish(); return 'talked to Zorp for them';
    }
    // Recover the Doom Shards from ruin chests
    if (st.id === 'shards') {
      const p = this.fp(); let best = null, bd = 1e9;
      for (const k of ['tower', 'temple', 'dungeon', 'library']) { const t = ctx.spotOf(k, pid); if (t && p) { const d = Math.hypot(t.x - p.pos.x, t.z - p.pos.z); if (d < bd) { bd = d; best = k; } } }
      if (best && !near(best, 30)) { line('Shards are in the ruins. Ruins are here. Go.', 'The shards fell into the old ruins! This way!'); const r = await go(best); if (r !== 'ok') return r; }
      if (guide) { line('Treasure chests. Open them. Three shards. Even you can count to three.', 'Look for treasure chests! We need three Doom Shards!'); return (await waitTick(120)) ? 'they have the shards' : 'they are at a ruin looking for chests with Doom Shards'; }
      const r = ctx.act(pid, 'prepdoom', {}); line("Found 'em. Shards, Heart, Fang: you're all set.", 'I found the shards! Here, take them!');
      await waitTick(3); finish(); return 'found the shards for them' + (typeof r === 'string' && r.startsWith('gave') ? ` (${r})` : '');
    }
    // Boss fights at their altars
    if (st.boss === 'golem' || st.boss === 'queen') {
      const place = st.where;
      if (!near(place, 45)) { line(st.boss === 'golem' ? 'Stone henge. Big rock man lives under it. Portal.' : 'Jungle hive. Spiders. Lots of spiders. Portal.', st.boss === 'golem' ? "The henge! Where the Golem King sleeps..." : "Oh man, the hive. I hate spiders, Rick!"); const r = await go(place); if (r !== 'ok') return r; }
      const t = ctx.spotOf(place, pid); let alt = null;
      for (let i = 0; i < 30 && !alt && !this.cut; i++) { alt = t && ctx.findBlock(ctx.ALTAR[st.boss], Math.round(t.x), Math.round(t.z), 22); if (!alt) await sleep(400); }
      if (!alt) return `could not find the altar there (it may be broken: repair_area at ${t ? `${t.x}, ${t.z}` : 'the place'} fixes it)`;
      await walkTo(alt.x + 0.5, alt.z + 0.5, 2.6, 'guide');
      const name = st.boss === 'golem' ? 'the Golem King' : 'the Hive Queen';
      if (!ctx.bossList().some(b => b.type === st.boss)) {
        if (guide) {
          line(`That glowing thing's the altar. Right-click it and ${name} wakes up. I've got your back. Probably.`, `That's the altar! Right-click it to wake ${name}. W-we'll help you fight!`);
          for (let i = 0; i < 450 && !this.cut && !ctx.bossList().some(b => b.type === st.boss); i++) await sleep(200);
          if (!ctx.bossList().some(b => b.type === st.boss)) return this.cut ? 'paused at the altar' : `waiting for them to wake ${name} at the altar (${alt.x}, ${alt.z})`;
        } else {
          line(`Wakey wakey, ${name}.`, `O-okay, waking ${name} up... oh geez.`);
          const m = this.mob(); if (m) { m.yaw = Math.atan2(alt.x + 0.5 - m.pos.x, alt.z + 0.5 - m.pos.z); ctx.move(m, R ? 'rick_blast' : 'morty_shot'); } await sleep(450);
          ctx.act(pid, 'altar', { x: alt.x, y: alt.y, z: alt.z }); await sleep(800);
        }
      }
      const job = S.startFight(200);
      while (S.fightJob && !this.cut) await sleep(250);
      if (this.cut) return `fighting ${name}`;
      const out = await job; await waitTick(8);
      if (ticked()) { line(`Done. Grab the trophy before something else does.`, `We did it! Grab the trophy it dropped!`); return `${name} is down (${out}); the trophy dropped where it fell` }
      return `the fight ended without ${name} going down: ${out}`;
    }
    // DOOM
    if (st.boss === 'doom') return this.doomStep(pid, st, guide, { ticked, waitTick, line, go, walkTo, near });
    // Finding a place: portal there (guide: show the way)
    const place = st.where === 'citadel' ? 'citadel' : st.where;
    if (!near(place, place === 'citadel' ? 80 : 30)) {
      line(pick(["Portal's open. Step through, I'm not holding it all day.", 'There. Go. Science.']), pick(["Here we go! Through the portal!", "Ooh, the portal! Come on!"]));
      const r = await go(place); if (r !== 'ok') return r;
    }
    if (await waitTick(guide ? 4 : 5)) return 'they are there';
    const t = ctx.spotOf(place, pid);
    if (guide && t) { const m = this.mob(); await walkTo(t.x, t.z, 3, 'guide'); line("It's right here. Walk in.", "It's right over here! Come on!"); return (await waitTick(60)) ? 'they walked in' : `showed them the way (x ${t.x}, z ${t.z})`; }
    if (t) { await walkTo(t.x, t.z, 3, 'guide'); line("Here. This is it. Look around.", "Here it is! This is the place!"); }
    if (await waitTick(6)) return 'they are there'; finish(); return 'took them there and showed them the spot';
  }
  async doomStep(pid, st, guide, h) {
    const ctx = this.ctx, S = this.sys, R = this.id === 'rick', { ticked, waitTick, line, go, walkTo } = h;
    const doomUp = () => ctx.bossList().some(b => b.type === 'doom');
    if (!doomUp() && ctx.playerDim(pid) !== 'domain') {
      if (!h.near('citadel', 90)) { line("Doom's Citadel. Big green beam, bigger ego. Let's go.", "D-Doom's castle?! Okay, okay. Let's do this."); const r = await go('citadel'); if (r !== 'ok') return r; }
      const c = ctx.spotOf('citadel', pid); let th = null;
      for (let i = 0; i < 40 && !th && !this.cut; i++) { th = c && ctx.findBlock(ctx.ALTAR.doom, Math.round(c.x), Math.round(c.z), 40); if (!th) await sleep(400); }
      if (!th) return "could not find Doom's throne (if it's broken, repair_area at the citadel fixes it)";
      // Into the throne hall, in front of the dais.
      const fy = ctx.floorAt(th.x, th.z - 5, th.y + 1) ?? th.y - 1;
      ctx.portalFx(th.x + 0.5, fy, th.z - 4.5); ctx.act(pid, 'tp', { p: [th.x + 0.5, fy, th.z - 4.5] });
      await sleep(700); { const m = this.mob(); if (m) { m.pos.set(th.x + (R ? -2.5 : 2.5), fy, th.z - 3.5); m.vel && m.vel.set(0, 0, 0); ctx.portalIn(m, { x: th.x + 0.5, z: th.z - 6 }); } }
      await sleep(2000);
      const prep = ctx.act(pid, 'prepdoom', {});
      if (guide) {
        line(`That's his throne. ${typeof prep === 'string' && prep.startsWith('gave') ? 'I slipped you what it wants. ' : ''}Right-click it when you're ready. Then we fight.`, "Th-that's his throne! Right-click it when you're ready. We're right behind you!");
        for (let i = 0; i < 600 && !this.cut && !doomUp() && ctx.playerDim(pid) !== 'domain'; i++) await sleep(200);
        if (this.cut) return 'paused at the throne';
      } else {
        line(`${typeof prep === 'string' && prep.startsWith('gave') ? 'Throne wants shards, I brought shards. ' : ''}Knock knock, Doom.`, "Oh geez, oh geez, here we go...");
        const m = this.mob(); if (m) { m.yaw = Math.atan2(th.x + 0.5 - m.pos.x, th.z + 0.5 - m.pos.z); ctx.move(m, R ? 'rick_blast' : 'morty_shot'); } await sleep(450);
        ctx.act(pid, 'altar', { x: th.x, y: th.y, z: th.z }); await sleep(2600);
      }
      if (!ctx.online() && !doomUp() && ctx.playerDim(pid) === 'earth') { // single player: his throne opened a rift to his Domain
        line('Rift. Into it. Doom lives in there now. Dramatic guy.', 'W-we have to go IN there?!');
        await sleep(1500); const r = ctx.act(pid, 'rift', {}); if (r !== 'ok') return 'the rift did not open: ' + r;
      }
    }
    if (ctx.playerDim(pid) === 'domain' && !doomUp()) {
      for (let i = 0; i < 50 && !this.mob() && !this.cut; i++) await sleep(200);
      line('Across the causeway. He wakes up when you walk into his arena.', 'Across the bridge! D-don\'t look down!');
      for (let i = 0; i < 100 && !doomUp() && !this.cut; i++) { const m = this.mob(); if (m && !m.cmd) m.cmd = { kind: 'walk', x: 0, z: -66, run: true, stop: 3 }; await sleep(200); }
      if (!doomUp() && !this.cut) { const q = this.fp(); if (q) { ctx.portalFx(q.pos.x, q.pos.y, q.pos.z); ctx.act(pid, 'tp', { p: [0.5, 36, -64.5] }); } } // help them across
      for (let i = 0; i < 75 && !doomUp() && !this.cut; i++) await sleep(200);
    }
    if (!doomUp()) return this.cut ? 'paused on the way to Doom' : 'Doom has not woken up yet';
    line('Pylons first, they shield him. Then hit him with everything.', 'Shoot the glowing pylons first! They protect him!');
    const job = S.startFight(420);
    while (S.fightJob && !this.cut) await sleep(250);
    if (this.cut) return 'fighting Doom with them';
    const out = await job; await waitTick(10);
    return ticked() ? `DOOM IS DOWN (${out})` : `the fight ended: ${out}`;
  }
  // Build a blueprint from the library with its @ origin one block above the ground at (x, z).
  async buildBlueprint(name, x, z, block, opts = {}) {
    const bp = getBlueprint(name); if (!bp) return `unknown blueprint "${name}". Have: ${blueprintNames().join(', ')}`;
    const B = block && blockId(block) !== undefined ? block : bp.B, R = block && !bp.R ? block : bp.R || B;
    const y = Math.round(this.ctx.groundY(x, z)) + 1;
    const r = await this.runScript([`origin ${x} ${y} ${z}`, ...bp.lines.map(l => l.replace(/\{B\}/g, B).replace(/\{R\}/g, R))], opts);
    return `Built blueprint "${snake(name)}" at (${x}, ${y}, ${z}). ` + r;
  }
  // Every block in a box, layer by layer (top down), one character per block.
  sense(cx, cy, cz, r, h) {
    const ctx = this.ctx, CH = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789', codes = new Map(), counts = new Map(), layers = [];
    const code = id => { if (!codes.has(id)) codes.set(id, CH[codes.size % CH.length]); return codes.get(id); };
    const y1 = Math.max(1, cy - 3), y2 = Math.min(ctx.maxY(), cy + h); let prev = null;
    for (let y = y2; y >= y1; y--) {
      const rows = []; let any = false;
      for (let z = cz - r; z <= cz + r; z++) { let row = ''; for (let x = cx - r; x <= cx + r; x++) { const id = ctx.getBlock(x, y, z); if (id) { any = true; row += code(id); counts.set(id, (counts.get(id) || 0) + 1); } else row += '.'; } rows.push(row); }
      const body = any ? rows.join('\n') : 'all air'; layers.push(body === prev ? `y ${y}: same as above` : `y ${y}:${any ? '\n' : ' '}${body}`); prev = body;
    }
    return `Blocks around (${cx}, ${cy}, ${cz}): x ${cx - r}..${cx + r} left to right, z ${cz - r}..${cz + r} top to bottom, '.' = air.\n${layers.join('\n')}\nKey: ${[...codes].map(([id, c]) => `${c}=${nameOf(id)}`).join(', ')}\nCounts: ${[...counts].sort((p, q) => q[1] - p[1]).map(([id, n]) => `${nameOf(id)} ${n}`).join(', ')}`;
  }
  // Shoot a portal and step out next to a spot (on solid ground, not inside anything).
  async hop(m, x, z, stop = 1.5) {
    const ctx = this.ctx, dx = m.pos.x - x, dz = m.pos.z - z, d = Math.hypot(dx, dz) || 1;
    const tx = x + dx / d * Math.min(stop, d), tz = z + dz / d * Math.min(stop, d);
    ctx.portalFx(m.pos.x, m.pos.y, m.pos.z); await sleep(300); if (!this.mob()) return;
    m.pos.set(tx, ctx.groundY(tx, tz) + 1.05, tz); m.vel.set(0, 0, 0); ctx.portalFx(m.pos.x, m.pos.y, m.pos.z);
  }
  // Fill a box of blocks layer by layer with a little sparkle; never inside the player. Returns how many were set.
  async fill(id, ax1, ay1, az1, ax2, ay2, az2) {
    const ctx = this.ctx, r = v => Math.round(+v || 0);
    const x1 = Math.min(r(ax1), r(ax2)), x2 = Math.max(r(ax1), r(ax2)), y1 = Math.max(1, Math.min(r(ay1), r(ay2))), y2 = Math.min(ctx.maxY(), Math.max(r(ay1), r(ay2))), z1 = Math.min(r(az1), r(az2)), z2 = Math.max(r(az1), r(az2));
    const ps = ctx.players(), pin = (x, y, z) => ps.some(p => x === Math.floor(p.pos.x) && z === Math.floor(p.pos.z) && (y === Math.floor(p.pos.y) || y === Math.floor(p.pos.y) + 1));
    let placed = 0;
    for (let y = y1; y <= y2; y++) { for (let x = x1; x <= x2; x++) for (let z = z1; z <= z2; z++) { if (pin(x, y, z)) continue; ctx.setBlock(x, y, z, id); placed++; } ctx.fxAt((x1 + x2) / 2, y, (z1 + z2) / 2, 'sparks'); await sleep(40); }
    return placed;
  }
  async exec(name, a) {
    const ctx = this.ctx, m = this.mob(); if (!m) return 'you are not here';
    switch (name) {
      case 'say': this.said = true; this.speak(a.text); await sleep(120); return 'said'; // the bubble stays up; don't stall the next step
      case 'walk_to': return this.waitCmd(m, { kind: 'walk', x: +a.x, z: +a.z, run: !!a.run }, 32);
      case 'go_to': { const e = this.resolve(a.target); if (!e) return 'no such target'; return this.waitCmd(m, { kind: 'walk', x: e.pos.x, z: e.pos.z, run: !!a.run, stop: 1.8 }, 32); }
      case 'follow': { const e = this.resolve(a.target); if (!e) return 'no such target'; const s = clamp(a.seconds, 2, 30); return this.waitCmd(m, { kind: 'follow', target: () => this.resolve(a.target), dur: s }, s + 2); }
      case 'look_at': { const e = this.resolve(a.target); if (!e) return 'no such target'; return this.waitCmd(m, { kind: 'face', x: e.pos.x, z: e.pos.z }, 2); }
      case 'emote': { const k = EMOTES.includes(a.kind) ? a.kind : 'shrug'; m.react = { kind: k === 'nod' || k === 'headshake' ? k : k, t: 0, dur: 1.6 }; await sleep(300); return 'done'; }
      case 'portal_jump': {
        const cx = this.sys.home() ? 0 : m.pos.x, cz = this.sys.home() ? 0 : m.pos.z, x = clamp(a.x, cx - 80, cx + 80), z = clamp(a.z, cz - 80, cz + 80), y = ctx.groundY(x, z);
        ctx.portalFx(m.pos.x, m.pos.y, m.pos.z); await sleep(350); m.pos.set(x + 0.5, y + 1.05, z + 0.5); m.vel.set(0, 0, 0); ctx.portalFx(m.pos.x, m.pos.y, m.pos.z);
        return `you are now at (${x.toFixed(0)}, ${z.toFixed(0)})`;
      }
      case 'portal_player': {
        const p = this.fp(); if (!p) return 'the player is not here';
        const d = a.destination in PLACES ? a.destination : ctx.dimByName(String(a.destination || '')) || 'garage';
        ctx.portalFx(p.pos.x, p.pos.y, p.pos.z);
        setTimeout(() => ctx.act(p.id, 'travel', { place: d }), 700);
        return `portal opened, ${p.name} is going to ${PLACES[d]}`;
      }
      case 'give_player': {
        const p = this.fp(); if (!p) return 'the player is not here';
        if (this.giveCD > 0) return `not yet, you can give again in ${Math.ceil(this.giveCD)} seconds`;
        const id = GIFTS[a.item] ?? lookupName(ALL_ITEMS, a.item); if (id == null) return 'no such item in the game';
        if (ITEMS[id] && ITEMS[id].kind === 'trophy') return 'boss trophies can only be earned by beating the boss';
        const n = clamp(Math.round(a.count), 1, 64); ctx.act(p.id, 'give', { id, n }); this.giveCD = 12;
        return `gave ${n} ${nameOf(id)} to ${p.name}`;
      }
      case 'place_blocks': {
        const id = blockId(a.block); if (id === undefined) return 'unknown block name';
        const r = v => Math.round(+v || 0), n = (Math.abs(r(a.x2) - r(a.x1)) + 1) * (Math.abs(r(a.y2) - r(a.y1)) + 1) * (Math.abs(r(a.z2) - r(a.z1)) + 1);
        if (n > 400) return `too big (${n} blocks), max 400 per call; split it up`;
        if (Math.hypot((r(a.x1) + r(a.x2)) / 2 - m.pos.x, (r(a.z1) + r(a.z2)) / 2 - m.pos.z) > 48) return 'too far from you, walk closer first';
        m.react = { kind: 'point', t: 0, dur: 1.2 };
        const placed = await this.fill(id, a.x1, a.y1, a.z1, a.x2, a.y2, a.z2);
        return `placed ${placed} ${nameOf(id) || 'air'} blocks`;
      }
      case 'build': {
        const id = blockId(a.block) || B.STONE_BRICK; if (!BUILDS.includes(a.kind)) return 'unknown build';
        const x = Math.round(+a.x || 0), z = Math.round(+a.z || 0);
        if (Math.hypot(x - m.pos.x, z - m.pos.z) > 60) return 'too far from you, walk or portal_jump closer first';
        const boxes = plan(a.kind, x, Math.round(ctx.groundY(x, z)) + 1, z, clamp(Math.round(a.size), 3, a.kind === 'bridge' || a.kind === 'wall' ? 48 : 21), clamp(Math.round(a.height), 2, 30), id, FACING[a.facing] || FACING.south);
        m.react = { kind: 'point', t: 0, dur: 1.5 }; let placed = 0;
        for (const b of boxes) { placed += await this.fill(...b); if (placed > 20000) break; }
        return `built a ${a.kind} out of ${nameOf(id)} (${placed} blocks) at (${x}, ${z})`;
      }
      case 'take_player_to': {
        const p = this.fp(); if (!p) return 'the player is not with you';
        if (!(a.place in TRAVEL)) return 'unknown place';
        const bring = a.bring === 'both' ? ['rick', 'morty'] : a.bring === 'me' ? [this.id] : [];
        const who = a.who === 'everyone' ? this.sys.players() : [p];
        let r = '';
        for (const q of who) { ctx.portalFx(q.pos.x, q.pos.y, q.pos.z); const x = ctx.act(q.id, 'travel', { place: a.place }); if (q.id === 'me') r = x || ''; }
        if (typeof r === 'string' && r.startsWith('error')) return r;
        for (const k of bring) this.sys.companions.add(k); if (a.place === 'garage') this.sys.companions.clear(); this.sys.saveWith();
        ctx.portalFx(m.pos.x, m.pos.y, m.pos.z);
        return `portal opened for ${who.map(q => q.name).join(', ')}. ${r || ''}${bring.length && a.place !== 'garage' ? ` ${bring.map(k => this.sys.agents[k].name).join(' and ')} will come out next to the player and follow them.` : ''}`;
      }
      case 'find_place': { const p = this.fp(); const r = ctx.findPlace(a.place, p && p.id); return r || 'none found within range of the player; they need to explore further'; }
      case 'go_home': {
        if (this.sys.home()) return 'you are already home';
        this.sys.companions.delete(this.id); this.sys.saveWith(); ctx.portalFx(m.pos.x, m.pos.y, m.pos.z); await sleep(300);
        if (ctx.online()) this.sys.handoff(this, 'rick'); else ctx.removeMob(m);
        return 'you portaled home to the garage';
      }
      case 'game_guide': return ctx.guide(GUIDE_TOPICS.includes(a.topic) ? a.topic : 'Journey').slice(0, 6000);
      case 'how_to_craft': return recipeText(a.item);
      case 'spawn_creature': {
        if (!CREATURES.includes(a.kind)) return 'unknown creature';
        if (this.sys.spawned.filter(s => s.deadT < 0 && ctx.alive(s)).length >= 12) return 'too many of your creatures are around already';
        const n = clamp(Math.round(a.count), 1, 3), ids = [];
        for (let i = 0; i < n; i++) {
          const ang = Math.random() * Math.PI * 2, x = m.pos.x + Math.sin(m.yaw) * 2.5 + Math.cos(ang) * 1.2, z = m.pos.z + Math.cos(m.yaw) * 2.5 + Math.sin(ang) * 1.2;
          const s = ctx.spawn(a.kind, x, ctx.groundY(Math.floor(x), Math.floor(z)) + 1.05, z); if (s) { this.sys.spawned.push(s); ids.push(s.id); ctx.fxAt(x, s.pos.y + 0.5, z, 'portal'); }
        }
        return ids.length ? `spawned ${a.kind} with ids ${ids.join(', ')}` : 'it fizzled';
      }
      case 'attack': {
        const e = this.resolve(a.target); if (!e || e.rm) return e ? 'not your partner' : 'no such target';
        if (e.isPlayer) { // a player asked you to go after someone: laser blasts from close range
          const r = await this.waitCmd(m, { kind: 'walk', x: e.pos.x, z: e.pos.z, run: true, stop: 3 }, 12);
          if (e.pos.distanceTo(m.pos) > 6) return `could not reach ${e.name}: ${r}`;
          for (let i = 0; i < 4; i++) { m.swingT = 0.35; ctx.fxAt(e.pos.x, e.pos.y + 1, e.pos.z, 'sparks'); ctx.act(e.id, 'hurt', { n: 4, f: [m.pos.x, m.pos.y, m.pos.z], k: 5 }); await sleep(500); }
          return `blasted ${e.name} 4 times (8 hearts in Survival; in Creative they just get knocked around)`;
        }
        const r = await this.waitCmd(m, { kind: 'walk', x: e.pos.x, z: e.pos.z, run: true, stop: 1.6 }, 12);
        if (e.pos.distanceTo(m.pos) > 2.6) return 'could not reach it: ' + r;
        for (let i = 0; i < 3 && ctx.alive(e); i++) { m.swingT = 0.35; ctx.hurtMob(e, 5, m.pos); await sleep(450); }
        return ctx.alive(e) ? 'hit it 3 times, it is still up' : 'it is down';
      }
      case 'heal_player': {
        const p = this.fp(); if (!p) return 'the player is not here';
        if (this.healCD > 0) return `ray recharging, ${Math.ceil(this.healCD)} seconds`;
        const n = clamp(Math.round(a.amount), 1, 10); ctx.act(p.id, 'heal', { n: n * 2 }); this.healCD = 25; ctx.fxAt(p.pos.x, p.pos.y + 1, p.pos.z, 'heal');
        return `healed ${p.name} ${n} hearts`;
      }
      case 'launch_player': { const p = this.fp(); if (!p) return 'the player is not here'; const k = clamp(a.power, 1, 3); ctx.act(p.id, 'launch', { v: 6 + k * 5 }); ctx.fxAt(p.pos.x, p.pos.y, p.pos.z, 'boom'); return 'whoosh'; }
      case 'science_fx': { const e = this.resolve(a.target) || m; ctx.fxAt(e.pos.x, e.pos.y + 1, e.pos.z, a.kind); return 'done'; }
      case 'scan_area': {
        const cx = Math.round(+a.x || 0), cz = Math.round(+a.z || 0), r = clamp(Math.round(a.radius), 1, 10), codes = new Map(), rows = [];
        const code = id => { if (!codes.has(id)) codes.set(id, String.fromCharCode(65 + (codes.size % 26)) + (codes.size >= 26 ? codes.size : '')); return codes.get(id); };
        for (let z = cz - r; z <= cz + r; z++) { const row = []; for (let x = cx - r; x <= cx + r; x++) { const t = ctx.topBlock(x, z); row.push(t ? `${t.y}${code(t.id)}` : '-'); } rows.push(`z ${z}: ${row.join(' ')}`); }
        return `Top block per column, x from ${cx - r} to ${cx + r} left to right (height + letter):\n${rows.join('\n')}\nLetters: ${[...codes].map(([id, c]) => `${c} = ${nameOf(id)}`).join(', ')}.`;
      }
      case 'run_commands': return this.runScript(a.commands);
      case 'look_around': return this.observe('fresh look');
      case 'build_blueprint': {
        const x = Math.round(+a.x), z = Math.round(+a.z); if (!Number.isFinite(x) || !Number.isFinite(z)) return 'need x and z';
        if (Math.hypot(x - m.pos.x, z - m.pos.z) > 90) return 'too far from you, go there first (portal_jump or walk)';
        return this.buildBlueprint(a.name, x, z, a.block);
      }
      case 'save_blueprint': return saveBlueprint(a.name, a.about, a.commands);
      case 'sense_blocks': return this.sense(Math.round(+a.x || m.pos.x), Math.round(+a.y || m.pos.y), Math.round(+a.z || m.pos.z), clamp(Math.round(+a.radius || 5), 1, 8), clamp(Math.round(+a.height || 8), 1, 24));
      case 'find_blocks': {
        const id = blockId(a.block); if (id === undefined || !id) return 'unknown block';
        const r = clamp(Math.round(+a.radius || 24), 4, 48), cx = Math.floor(m.pos.x), cy = Math.floor(m.pos.y), cz = Math.floor(m.pos.z), top = ctx.maxY(), hits = [];
        for (let x = cx - r; x <= cx + r; x++) for (let z = cz - r; z <= cz + r; z++) for (let y = 1; y <= top; y++) if (ctx.getBlock(x, y, z) === id) hits.push([x, y, z]);
        if (!hits.length) return `no ${nameOf(id)} within ${r} blocks`;
        const d = h => Math.hypot(h[0] - cx, h[1] - cy, h[2] - cz); hits.sort((p, q) => d(p) - d(q));
        return `${hits.length} ${nameOf(id)} within ${r} blocks. Nearest: ${hits.slice(0, 12).map(h => `(${h.join(', ')}) ${Math.round(d(h))} away`).join('; ')}`;
      }
      case 'see_player': {
        const p = a.target ? this.resolve(a.target) : this.fp(); if (!p || !p.isPlayer) return 'no such player here';
        const L = ctx.playerLook && ctx.playerLook(p.id); if (!L) return 'you cannot see them right now';
        const out = [];
        if (L.photo) out.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: L.photo } }, { type: 'text', text: `Photo of ${p.name} from the front.` });
        if (L.skin) out.push({ type: 'image', source: { type: 'base64', media_type: 'image/png', data: L.skin } }, { type: 'text', text: 'Their skin texture (a Minecraft-style 64x64 skin sheet: face top-left at the head section, body and limbs below). Read it to see their face, hair, clothes and colors.' });
        out.push({ type: 'text', text: L.text + ' Describe what you really see, and say who or what they look like if they ask.' });
        return out;
      }
      case 'fetch_player': return this.fetchPlayer(a);
      case 'do_objective': { // only when a player really asked for it, never on a whim (it ticks real progress)
        const ask = this.lastAsk && performance.now() - this.lastAsk.t < 240000 ? this.lastAsk.text.toLowerCase() : '';
        if (!ask) return 'Not done: nobody asked you to do their quests. Offer it in one line and wait for a yes.';
        if (a.mode === 'guide') a.mode = 'show';
        if (a.mode === 'do' && !/(for me|do it|do that|do them|do the|do my|do every|do all|you do|complete|finish|skip|beat it|get it done|yes|yeah|sure|go ahead)/.test(ask)) return `Not done: they didn't ask you to do it for them ("${ask.slice(0, 80)}"). Help at a lower level instead (hint, lead, take or show).`;
        if (a.all && !/(every|all|rest|whole|entire|doom|the end)/.test(ask)) a.all = false; // "do the next one" means one
        return this.quest(a);
      }
      case 'fight_boss': {
        if (a.stop) { if (!this.sys.fightJob) return 'you were not fighting'; this.sys.fightJob.stop = true; return 'stopped fighting'; }
        if (!ctx.bossList().length) return 'there is no boss awake near the player';
        this.sys.startFight(240); await sleep(400); return 'you and your partner are in the fight now, with your moves; it keeps going in the background until the boss is down. Cheer them on.';
      }
      case 'repair_area': {
        if (!ctx.restore) return 'repairing is not available here';
        const x = Math.round(+a.x || 0), z = Math.round(+a.z || 0), r = clamp(Math.round(+a.radius || 12), 2, 32);
        if (Math.hypot(x - m.pos.x, z - m.pos.z) > 90) return 'too far from you, go there first (portal_jump or walk)';
        const n = ctx.restore(x, z, r); ctx.fxAt(x, ctx.groundY(x, z) + 2, z, 'sparks');
        return n ? `restored ${n} blocks to how the world originally built them (within ${r} of ${x}, ${z})` : 'nothing there differs from the original world: it is already intact';
      }
      case 'look': {
        const e = a.target ? this.resolve(a.target) : null;
        const at = e ? { x: e.pos.x, y: e.pos.y + 1.2, z: e.pos.z } : a.x !== undefined && a.z !== undefined ? { x: +a.x, y: a.y !== undefined ? +a.y : ctx.groundY(+a.x, +a.z) + 2, z: +a.z } : null;
        if (a.target && !e) return `can't find ${a.target}`;
        return this.picture(at, !!a.from_above) || 'your eyes failed for a moment (no picture)';
      }
      case 'wait': { const t0 = performance.now(), ms = clamp(a.seconds, 1, 15) * 1000; this.cut = false; while (performance.now() - t0 < ms && !this.cut) await sleep(150); return this.cut ? 'interrupted: someone is talking to you' : 'waited'; }
      case 'ride_ship': {
        const p = this.fp(); if (!p) return 'the player is not with you';
        let key = String(a.place || '').trim().toLowerCase();
        if (!(key in TRAVEL) && key !== 'coords') { const id = ctx.dimByName(String(a.place || '')); if (!id) return 'unknown place: use a take_player_to place, a dimension you made (id or name), or "coords" with x and z'; key = id; }
        if (key === 'coords' && !(Number.isFinite(+a.x) && Number.isFinite(+a.z))) return 'coords needs x and z';
        const r = ctx.act(p.id, 'ride', { place: key, x: +a.x, z: +a.z, vid: this.id });
        if (typeof r === 'string' && r.startsWith('error')) return r;
        if (key === 'garage') this.sys.companions.delete(this.id); else this.sys.companions.add(this.id); this.sys.saveWith(); // you stick around after the ride (go_home to leave)
        return `You pulled up in your ship and ${p.name} climbed in next to you. ${r === 'ok' ? 'You are flying them there now.' : r} You land in 10 to 40 seconds; talk during the flight.`;
      }
      case 'create_dimension': {
        const blk = (n, d) => { if (!n) return d; const id = lookupName(ALL_ITEMS, String(n)); return id != null && id < 256 && BLOCK_DEFS[id] ? id : d; };
        const def = { name: String(a.name || '').slice(0, 28), terrain: a.terrain, scale: a.scale, top: blk(a.top_block, B.GRASS), under: blk(a.under_block, B.DIRT), deep: blk(a.deep_block, B.STONE),
          sky: String(a.sky_color || ''), day: a.brightness, g: a.gravity, sea: !!a.sea, feature: a.feature, fblock: blk(a.feature_block, B.CRYSTAL), fblock2: blk(a.feature_block2, B.LEAVES), density: a.density ?? 0.4, hello: a.hello };
        const id = ctx.makeDim(def); if (!id) return 'error: that dimension did not stabilize (give it a name with letters or numbers)';
        ctx.portalFx(m.pos.x, m.pos.y, m.pos.z);
        const D = ctx.dimInfo(id), p = this.fp();
        let r = `Created dimension "${D.name}" (id ${id}): ${D.terrain} terrain of ${nameOf(D.top)} over ${nameOf(D.under)} and ${nameOf(D.deep)}, sky ${String(a.sky_color)}, gravity ${D.g}, ${D.sea ? 'with a sea, ' : ''}${D.feature !== 'none' ? D.feature + ' of ' + nameOf(D.fblock) : 'no features'}. It is on every portal gun now. To bring someone there later: portal_player or ride_ship with its id (take_player_to does not know it).`;
        if (p && a.take_player === 'portal') { ctx.portalFx(p.pos.x, p.pos.y, p.pos.z); setTimeout(() => ctx.act(p.id, 'travel', { place: id }), 700); r += ` ${p.name} is going there through a portal.`; }
        else if (p && a.take_player === 'ship') { const x = ctx.act(p.id, 'ride', { place: id, vid: this.id }); this.sys.companions.add(this.id); this.sys.saveWith(); r += typeof x === 'string' && x.startsWith('error') ? ` The ride failed: ${x}` : ` You picked ${p.name} up in your ship and are flying them there.`; }
        return r;
      }
      case 'remember': this.sys.remember(this.id, String(a.note).slice(0, 200)); return 'saved';
    }
    return 'unknown tool';
  }
  // ---- no key: they still help. A plain-words reader picks the job, the same routines as online do the work ----
  async helpOffline(text) {
    const ctx = this.ctx, R = this.id === 'rick', t = ' ' + String(text).toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ') + ' ';
    const say = (r, m) => { const l = R ? r : m; if (l) this.speak(l); }, has = re => re.test(t), m = this.mob(), p = this.fp();
    const pose = k => { const q = this.mob(); if (q && !this.sys.fightJob) q.pose = k; };
    if (!m) return;
    this.leadTok = (this.leadTok || 0) + 1; // a new ask ends any walk we were leading
    if (p) m.yaw = Math.atan2(-(p.pos.x - m.pos.x), -(p.pos.z - m.pos.z));
    // stop what we're doing
    if (has(/ (stop|cancel|never ?mind|forget it|chill|enough) /)) {
      m.cmd = null; const o = this.other(); if (o && o.job) o.interrupt(this.ctx.playerName());
      if (this.sys.fightJob) { this.sys.fightJob.stop = true; this.sys.autoFightCD = 60; }
      return say('Fine. Stopping. *burp*', 'O-okay, I stopped!');
    }
    if (has(/ (wait|hold on|hang on|one sec|a sec|pause) /)) { m.cmd = null; return say('I\'m listening. Say "keep going" when you\'re done.', 'O-okay, I\'ll wait! Say "keep going" when you\'re ready.'); }
    if (this.lastQuest && has(/ (keep going|continue|carry on|resume|go on|go ahead|ok go|lets go|let's go) /) && !this.placeIn(t)) {
      say('Back to it.', 'O-okay, let\'s keep going!'); await this.quest(this.lastQuest); if (this.cut) return;
      const n = p && ctx.questStep(p.id); return say(n ? `Done. Next is "${n.title}".` : 'Done.', n ? `D-done! Next is "${n.title}"!` : 'Done!');
    }
    // the Journey: what's next / do it / guide me
    if (has(/ (go get|get|bring|fetch|grab|find|go say|tell|call) /) && has(/ (friend|friends|buddy|him|her|them|guy|girl|new|joined|player|bro)\b/) || ctx.everyone().some(q => q.id !== (p && p.id) && q.name.length > 2 && t.includes(' ' + q.name.toLowerCase()) && has(/ (get|bring|fetch|grab|find|tell|call|say) /))) {
      const named = ctx.everyone().find(q => q.id !== (p && p.id) && t.includes(' ' + q.name.toLowerCase()));
      say('Ugh, fine. Be right back.', 'O-okay, I\'ll go get them!');
      const r = await this.fetchPlayer({ target: named ? named.name : 'newest', to: has(/ (tell|say) /) && !has(/ (bring|get|fetch|come)/) ? 'stay' : 'me' });
      if (/^(nobody|no player)/.test(r)) say(r, r);
      return;
    }
    const questy = has(/ (quest|journey|mission|objective|step|story|doom|golem|queen|hive|citadel|throne|altar|stuck|hint|clue|lost) /) || has(/ (what's|whats|what is) next /)
      || (this.hintAt && performance.now() - this.hintAt < 300000 && has(/ (take me|lead|walk me|show me|bring me|portal me|get me) /) && has(/ (there|it|the way|that way) /) && !this.placeIn(t)); // "take me there" right after a hint
    if (questy) {
      const st = p && ctx.questStep(p.id);
      const lvl = has(/ (for me|you do|do it|complete|finish|skip|do every|do all|do the rest)/) ? 'do' : has(/ (show me how|how do i|teach|guide me|guide)/) ? 'show' : has(/ (portal me|take me|teleport|get me there|bring me)/) ? 'take' : has(/ (show me|lead|walk me|which way|where is|where's|wheres|can't find|cant find|lost)/) ? 'lead' : has(/ (help|stuck|hint|clue|what do i)/) ? 'hint' : null;
      const ask = !lvl && (!has(/ (do|finish|complete|beat|take me|help me|guide|show me|walk me|lead|let's|lets|start|go) /) || has(/ (what|where|how|which|is there|tell me|explain)/)) && !has(/ (do it|do the|do my|do every|do all|for me|take me|guide|show me|help me|walk me|lead)/);
      if (st === null) return say('Your whole Journey\'s done. You beat it. I\'m almost impressed.', 'Y-you finished the whole Journey! That\'s amazing!');
      if (!st) return say('I can\'t read your Journey from here.', 'I-I can\'t see your Journey right now.');
      if (ask) return say(`Next up: ${st.title}. ${st.hint || ''}`.slice(0, 230), `N-next is "${st.title}". ${st.hint || ''}`.slice(0, 230));
      // the help ladder: a clue, walk them there, portal them there, show them how, or (only when asked) do it
      if (lvl && lvl !== 'do' && lvl !== 'show') {
        this.helped = this.helped || {}; const n = this.helped[st.id] = (this.helped[st.id] || 0) + 1;
        this.hintAt = performance.now();
        if (lvl === 'hint') { this.questHint(p.id, st, n); const h = { ...this.hintFacts, where: String(this.hintFacts.where || '').replace(' of them', ' from you').replace("They're", "You're") }; return say(n <= 1 ? `${st.hint.split('.')[0]}. That's all you get. For now.` : `${st.hint} ${h.where} Want me to walk you there?`, n <= 1 ? `H-here's a hint: ${st.hint}` : `${st.hint} ${h.where} I-I can walk you there if you want!`); }
        const r = lvl === 'lead' ? await this.questLead(p.id, st) : await this.questTake(p.id, st);
        if (/too far|can only|can't walk/.test(r)) say('Too far to walk. Want a portal? Say "take me there".', 'It\'s really far! Say "take me there" and we\'ll portal!');
        return;
      }
      const guide = lvl === 'show' || has(/ (guide|show me|walk me|lead|myself|i ll do|i will do|i want to do|help me do|with me|teach)/);
      const all = has(/ (every|all|rest|whole|entire|everything|the end) /) || (has(/ doom /) && !has(/ next /));
      say(guide ? (all ? 'Alright, tour mode. I\'ll show you every step, you do the work.' : `Fine, I'll walk you through "${st.title}". You do it.`) : (all ? 'Every quest? Ugh. Fine. Strap in, we\'re speedrunning your life.' : `"${st.title}"? I'll knock it out. Watch a genius work.`),
        guide ? 'O-okay! I\'ll show you where to go, you got this!' : (all ? 'W-we\'re doing ALL of them? Okay, okay, let\'s go!' : 'Okay! I-I\'ll help do that one!'));
      this.lastQuest = { mode: guide ? 'guide' : 'do', all }; const r = await this.quest(this.lastQuest);
      if (this.cut) return;
      const done = ctx.questStep(p.id);
      if (done === null) return say('That\'s the whole Journey. Doom\'s done. You\'re welcome.', 'W-we did it! The whole thing!');
      const last = r.split('\n').pop() || '';
      if (done && st && done.id === st.id) return say(`Not done yet: ${last.replace(/^[^:]*: /, '')}`.slice(0, 220), `Hmm, w-we're stuck: ${last.replace(/^[^:]*: /, '')}`.slice(0, 220));
      return say(done ? `Done. Next is "${done.title}". Say the word.` : 'Done.', done ? `We did it! Next is "${done.title}"!` : 'We did it!');
    }
    // boss fights and danger
    if (has(/ (fight|boss|kill|attack|shoot|defend|protect|save me|help me|monster|beat) /)) {
      if (ctx.bossList().length) { if (!this.sys.fightJob) this.sys.startFight(240); return say('Boss? Finally, something fun. Morty, flank it!', 'O-okay, I-I got your back! Rick, let\'s go!'); }
      const foe = ctx.creaturesNear((p || m).pos, 18).filter(c => c.info && c.info.hostile).sort((a, b) => a.pos.distanceTo((p || m).pos) - b.pos.distanceTo((p || m).pos))[0];
      if (foe) { await this.exec('attack', { target: String(foe.id) }); return say('Handled.', 'G-got it!'); }
      if (has(/ help me /) && p && (p.health ?? 20) < 12) { await this.exec('heal_player', { amount: 6 }); return say('There. Try not to die, it\'s paperwork.', 'Here, let me heal you!'); }
      if (!has(/ help me /)) return say('There\'s nothing here worth shooting.', 'I-I don\'t see anything to fight.');
    }
    if (has(/ (heal|hurt|dying|health|hearts|medic|bleeding) /)) { const r = await this.exec('heal_player', { amount: 6 }); return say(r.startsWith('healed') ? 'Healing ray. Don\'t make it weird.' : `Ray's recharging. ${r}`, r.startsWith('healed') ? 'Th-there! Feel better?' : `It's still charging! ${r}`); }
    // travel
    if (has(/ (take me|bring me|portal me|send me|teleport|go to|lets go|let s go|travel|fly me) /)) {
      const place = this.placeIn(t);
      if (!place) return say(`Where? I know: ${Object.keys(TRAVEL).slice(0, 12).join(', ')}...`, 'W-where to? Like the moon, or a village, or the citadel?');
      pose('guide'); say(`Portal's open. ${TRAVEL[place].split(/[(,]/)[0]}, here we come.`, `${TRAVEL[place].split(/[(,]/)[0]}? Okay, h-here we go!`); await sleep(900);
      const r = await this.exec('take_player_to', { place, bring: 'both' }); if (!r.startsWith('portal')) say(r, r); return;
    }
    if (has(/ (go home|leave|go away|bye|get lost|scram) /)) { const r = await this.exec('go_home', {}); return say(r.startsWith('you portaled') ? '' : 'I AM home.', ''); }
    if (has(/ (follow|come here|come with|come on|over here|with me|join me|wya|where you at|where are you|where r u|portal to me|pull up|come to me|get over here) /)) {
      for (const k of ['rick', 'morty']) this.sys.companions.add(k); this.sys.saveWith(); ctx.spawnSoon && ctx.spawnSoon();
      if (p) m.cmd = { kind: 'follow', target: () => this.fp(), dur: 10, run: true };
      return say('Fine, I\'ll tag along. Don\'t make it weird.', 'C-coming! Wait up!');
    }
    // stuff
    if (has(/ (give|need|want|hand|gimme|can i have|get me) /)) {
      const item = this.itemIn(t);
      if (!item) return say('Give you what? Be specific, I\'m a genius not a mind reader. Well, I am, but no.', 'U-um, give you what exactly?');
      const one = /pickaxe|sword|axe|shovel|portal_gun|helmet|chest|boots|leggings|bow/.test(item), n = parseInt((t.match(/ (\d+) /) || [])[1], 10);
      const r = await this.exec('give_player', { item, count: n > 0 ? n : one ? 1 : 16 });
      return say(r.startsWith('gave') ? `${r.replace(/^gave/, 'Here:')}. Don't lose it.` : r, r.startsWith('gave') ? `${r.replace(/^gave/, 'H-here:')}!` : r);
    }
    if (has(/ (build|make me|construct|put up) /)) {
      const bps = blueprintNames(), name = bps.find(b => t.includes(' ' + b.replace(/_/g, ' ') + ' ') || t.includes(' ' + b + ' '));
      const kind = BUILDS.find(b => t.includes(' ' + b));
      if (!name && !kind) return say(`Build what? I've got plans for: ${bps.slice(0, 10).join(', ')}.`, `W-what should I build? Rick has: ${bps.slice(0, 8).join(', ')}.`);
      const c = p || m, fx = -Math.sin(c.yaw ?? m.yaw ?? 0), fz = -Math.cos(c.yaw ?? m.yaw ?? 0);
      const x = Math.round(c.pos.x + (p ? (p.pos.x - m.pos.x) : fx) / (p ? Math.max(1, p.pos.distanceTo(m.pos)) : 1) * 10), z = Math.round(c.pos.z + (p ? (p.pos.z - m.pos.z) : fz) / (p ? Math.max(1, p.pos.distanceTo(m.pos)) : 1) * 10);
      say(`One ${name || kind}, coming up. Stand back.`, `O-okay! Building a ${name || kind}!`); pose('build');
      const r = name ? await this.exec('build_blueprint', { name, x, z }) : await this.exec('build', { kind, x, z, size: 9, height: 6, block: 'stone_brick' });
      return say(/error|unknown|too far/.test(r) ? r.slice(0, 200) : 'Done. Architecture. Nailed it.', /error|unknown|too far/.test(r) ? r.slice(0, 200) : 'T-ta-da!');
    }
    if (has(/ (repair|fix|restore|rebuild) /)) {
      const c = p || m; pose('build'); const r = await this.exec('repair_area', { x: c.pos.x, z: c.pos.z, radius: 14 });
      return say(r.startsWith('restored') ? 'Fixed. Like it never happened.' : 'Nothing\'s broken here.', r.startsWith('restored') ? 'A-all fixed!' : 'Everything looks fine already!');
    }
    if (has(/ (how do i|how to|recipe|craft) /)) {
      const w = t.replace(/ (how do i|how to|recipe for|recipe|craft|make|a|an|the|get|for|me|you) /g, ' ').trim();
      const r = recipeText(w.replace(/ /g, '_')); return say(String(r).slice(0, 230), String(r).slice(0, 230));
    }
    if (has(/ (night|day) /) && has(/ (make it|set|turn|skip) /)) { const w = has(/ night /) ? 'night' : 'day'; await this.runScript([`time ${w}`]); return say(`Boom. ${w === 'day' ? 'Sunshine' : 'Spooky time'}.`, 'Whoa, I-I changed the time!'); }
    if (has(/ (hi|hello|hey|yo|sup) /)) return say('What. I\'m busy being a genius. Ask me for a quest, a portal, a fight...', 'H-hi! I can help with quests, fights, portals, stuff like that!');
    say(pick(REPLY[this.id]), pick(REPLY[this.id]));
    if (!this.sys.hintedOff) { this.sys.hintedOff = true; await sleep(2400); say('Try: "give me a hint", "take me there", "guide me", "take me to the moon", "heal me", "build a castle", "help me fight".', 'Y-you can ask us stuff like "do every quest", "take me to the citadel", or "heal me"!'); }
  }
  placeIn(t) {
    const words = [['moon', 'moon'], ['lumen', 'moon'], ['cindral', 'rubra'], ['red planet', 'rubra'], ['amoretta', 'amora'], ['pink', 'amora'], ['frostmere', 'glacia'], ['ice planet', 'glacia'], ['mossvane', 'verdant'], ['mushroom', 'verdant'],
      ['emberwake', 'ember'], ['volcano', 'ember'], ['nimbara', 'velorum'], ['sky island', 'velorum'], ['cronenberg', 'cronen'], ['garage', 'garage'], ['your house', 'c137'], ['c137', 'c137'], ['c 137', 'c137'], ['kessa', 'kessa'], ['tumble', 'tumble'], ['ring', 'halo'],
      ['doom', 'citadel'], ['throne', 'citadel'], ['golem', 'henge'], ['queen', 'hive'], ['crash', 'crash'], ['zorp', 'crash'], ['spawn', 'spawn'], ['earth', 'earth'], ['home', 'home_village']];
    for (const k of Object.keys(TRAVEL)) if (k.length > 3 && t.includes(' ' + k.replace(/_/g, ' '))) return k;
    for (const [w, k] of words) if (t.includes(' ' + w) && k in TRAVEL) return k;
    return null;
  }
  itemIn(t) {
    const w = t.trim().split(' ').filter(x => x.length > 2 && !/^(give|need|want|hand|gimme|can|have|get|some|the|and|please|more|you|for|me|any|lot|lots|of|rick|morty)$/.test(x));
    for (let i = 0; i < w.length - 1; i++) for (const k of [w[i] + '_' + w[i + 1], w[i] + '_' + w[i + 1].replace(/s$/, '')]) if (ALL_ITEMS[k] != null || k in GIFTS) return k;
    for (const k of Object.keys(GIFTS)) if (t.includes(' ' + k.replace(/_/g, ' '))) return k;
    for (const x of w) { if (ALL_ITEMS[x] != null) return x; if (ALL_ITEMS[x.replace(/s$/, '')] != null) return x.replace(/s$/, ''); }
    for (const x of w) { const k = Object.keys(ALL_ITEMS).find(n => n.endsWith('_' + x.replace(/s$/, ''))); if (k) return k; }
    return null;
  }
  // Without being asked: jump into boss fights next to the player, patch them up when they're hurting.
  autoHelp(dt) {
    const ctx = this.ctx, S = this.sys, m = this.mob(), p = this.fp(); if (!m || !p || ctx.paused()) return false;
    if ((this.autoT = (this.autoT ?? 2) - dt) > 0) return false; this.autoT = 1.5;
    if (this.id === 'rick' && !S.fightJob && (S.autoFightCD = (S.autoFightCD || 0) - 1.5) <= 0) {
      const b = ctx.bossList().find(b => b.state !== 'burrow' && b.state !== 'hide' && Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z) < 48);
      if (b && p.pos.distanceTo(m.pos) < 60) { S.autoFightCD = 20; S.startFight(240); this.speak(pick(['Boss fight! Morty, with me!', 'Oh, it\'s ON. Stand back, kid.', 'Something big wants to die. Let\'s help it.'])); return true; }
    }
    if (this.id === 'morty' && this.healCD <= 0 && (p.health ?? 20) <= 8 && p.pos.distanceTo(m.pos) < 30) {
      this.exec('heal_player', { amount: 6 }).then(r => r.startsWith('healed') && this.speak(pick(['H-hold on, I got you!', 'You\'re hurt! Here!', 'Healing ray! Rick showed me this one.'])));
      return true;
    }
    return false;
  }
  // ---- no key: a small scripted brain ----
  offline(dt) {
    const m = this.mob(), ctx = this.ctx; if (!m || this.busy) return;
    // Claude is only briefly unavailable (busy or a network hiccup): don't fake it with canned lines. Keep what you
    // said; the real Rick or Morty answers it as soon as Claude is back. One short "hang on" so it isn't silent.
    if (this.sys.briefOutage()) {
      if (this.inbox.some(h => h.direct) && !this.holdSaid) { this.holdSaid = true; this.speak(this.id === 'rick' ? 'Hold on, my brain\'s buffering. *burp* Give me a sec.' : 'O-one sec, I\'m thinking!'); }
      return;
    }
    if (this.inbox.some(h => h.direct)) { // no Claude: read what they asked and do it with the same moves
      const said = this.inbox.filter(h => h.direct).map(h => h.text).pop() || ''; this.inbox.splice(0);
      this.busy = true; this.job = true; this.cut = false;
      sleep(500).then(() => this.helpOffline(said)).catch(e => console.warn('[rick&morty offline]', e))
        .finally(() => { this.busy = false; this.job = false; const q = this.mob(); if (q && !this.sys.fightJob) q.pose = ''; });
      return;
    }
    this.inbox.splice(0);
    if (this.autoHelp(dt)) return;
    if ((this.offT -= dt) > 0 || !this.sys.home()) return; // away from home they just tag along
    this.offT = 7 + Math.random() * 9;
    const r = Math.random(), o = this.other() && this.other().mob();
    if (r < 0.35) this.speak(pick(IDLE[this.id]));
    else if (this.id === 'morty' && o && r < 0.7) { m.cmd = { kind: 'follow', target: () => this.ctx.findMob('rick'), dur: 8 }; }
    else if (r < 0.75) { const [x, z] = this.id === 'rick' ? pick([[-3, -9], [2, -9], [9, 3], [0, 3]]) : [Math.random() * 10 - 5, Math.random() * 8 - 4]; m.cmd = { kind: 'walk', x, z }; }
    else { m.react = { kind: pick(['think', 'shrug', 'point']), t: 0, dur: 1.6 }; if (this.id === 'rick') ctx.fxAt(m.pos.x + Math.sin(m.yaw), m.pos.y + 1.2, m.pos.z + Math.cos(m.yaw), 'sparks'); }
  }
}

export class Agents {
  constructor(ctx) {
    this.lastInput = performance.now(); // the host's own keyboard/mouse: when nobody touches it, it's just a computer hosting the game
    for (const ev of ['keydown', 'mousedown', 'touchstart', 'wheel']) addEventListener(ev, () => { this.lastInput = performance.now(); }, { passive: true, capture: true });
    this.ctx = ctx; this.cfg = { key: '', model: AI_MODELS[0][0], auto: true, cap: 300, ...this.load() };
    if (!this.cfg.haiku) { this.cfg.model = 'claude-haiku-5-5'; this.cfg.haiku = 1; this.save(); } // everyone moves to Haiku once
    this.agents = { rick: new Agent(this, 'rick'), morty: new Agent(this, 'morty') };
    this.calls = 0; this.spawned = []; this.recent = []; this.chatOpen = false; this.chatTo = 'rick'; this.failT = 0; this.hinted = false;
    this.companions = new Set(); localStorage.removeItem(WITH); // they start at their garage; phone them (P) when you want them
    this.buildSettings(); this.buildChat();
  }
  load() { try { return JSON.parse(localStorage.getItem(STORE) || '{}'); } catch { return {}; } }
  save() { localStorage.setItem(STORE, JSON.stringify(this.cfg)); }
  home() { return this.ctx.dim() === 'rick'; }
  // A host nobody has touched for 90 seconds (a PC at home keeping the game up) isn't a player to talk to or follow.
  hostAway() { return this.ctx.online() && this.ctx.isHost() && performance.now() - this.lastInput > 90000; }
  players() { const ps = this.ctx.players(); return this.hostAway() ? ps.filter(p => p.id !== 'me') : ps; }
  // Each one's conversation with Claude (what was said and done) survives a reload.
  loadConvo(id) { try { const l = JSON.parse(localStorage.getItem(CONVO + id) || '[]'); return Array.isArray(l) ? trimConvo(l) : []; } catch { return []; } }
  saveConvo(a) { try { localStorage.setItem(CONVO + a.id, JSON.stringify(trimConvo(a.messages, 40), (k, v) => v && v.type === 'image' ? { type: 'text', text: '[a picture]' } : v)); } catch { } } // pictures aren't saved (too big)
  // Every chat line in the game reaches them too; saying their name wakes them up.
  overhear(name, text) {
    if (!name || typeof text !== 'string') return;
    this.recent.push(`${name}: "${text.slice(0, 200)}"`); if (this.recent.length > 60) this.recent.shift();
    for (const k of ['rick', 'morty']) {
      if (!this.runs(k)) continue;
      const a = this.agents[k], direct = new RegExp('\\b' + a.name + '\\b', 'i').test(text);
      a.hear(name + ' (in chat)', text.slice(0, 300), direct);
      if (direct) a.focus = this.ctx.players().find(p => p.name === name)?.id || a.focus;
      if (direct && this.live) { if (a.busy) a.interrupt(name); else { a.nextT = 0; a.wake = 'someone said your name in the chat'; } }
    }
  }
  // The player's own command console (/fill, /sphere, /bp castle ...): the same engine Rick and Morty build with.
  playerScript(text, blueprint) {
    const P = this.players().find(p => p.id === 'me'); if (!P) return Promise.resolve('not in a world');
    const A = this.agents.rick;
    if (blueprint) return A.buildBlueprint(blueprint.name, blueprint.x, blueprint.z, blueprint.block, { player: P });
    return A.runScript(String(text).split(/\n|;/), { player: P });
  }
  // Something just happened to a player (hit, in danger, died, woke a boss): everyone hears it, and the one with them
  // reacts right now (urgent things even cut into what they're doing).
  gameEvent(text, urgent) {
    const now = performance.now(), key = text.slice(0, 30); this.evT = this.evT || {}; if (now - (this.evT[key] || 0) < (urgent ? 4000 : 10000)) return; this.evT[key] = now;
    let woke = false;
    for (const k of ['morty', 'rick']) { // Morty looks after the player first
      const a = this.agents[k]; if (!this.runs(k) || !a.mob()) continue;
      a.hear('[game]', text, false);
      if (woke || !this.live || !urgent || !this.with(k)) continue;
      if (a.busy) a.interrupt('something urgent'); else if (!a.wake) a.wake = `LIVE: ${text}. React right now (help them, in a quick line and a fast action).`;
      woke = true;
    }
  }
  // A Journey step got done (here or on a friend's computer): tell whoever is running, and let one react.
  // Rick and Morty fight a boss together: circling at their own range, dodging, Blender-keyframed moves with
  // hits timed to the frames, a signature move now and then, barks. Runs in the background (they can talk).
  startFight(maxT = 240) {
    if (this.fightJob) return this.fightJob.p;
    const job = { stop: false };
    job.p = this.fightLoop(job, maxT).finally(() => { if (this.fightJob === job) this.fightJob = null; });
    this.fightJob = job; return job.p;
  }
  async fightLoop(job, maxT) {
    const ctx = this.ctx, t0 = performance.now(), st = {}, hits = { rick: 0, morty: 0 }, now = () => (performance.now() - t0) / 1000;
    const BARK = {
      rick: ['Eat portal, ya big dummy!', 'Wubba lubba dub dub!', "I've fought scarier things in my sock drawer.", 'Morty, shoot the thing! Not me, the THING!', 'This is gonna leave a mark. On you.', 'Science, Morty! SCIENCE!'],
      morty: ['Oh geez, oh geez, oh geez!', 'I-I hit it! Rick, I hit it!', 'Why is it always the big ones?!', "I'm doing it! I'm actually doing it!", 'AAAAAAH!', 'Take that! ...please?'],
    };
    const dmgOf = { rick_blast: [5], rick_flask: [9], rick_drop: [3, 13], morty_shot: [4], morty_flurry: [2.5, 2.5, 2.5, 2.5] };
    let won = false;
    while (!job.stop && now() < maxT) {
      const p = this.agents.rick.fp() || this.agents.morty.fp();
      const all = ctx.bossList(), live = all.filter(b => { const ref = p ? p.pos : null; return !ref || Math.hypot(b.pos.x - ref.x, b.pos.z - ref.z) < 80; });
      const t = now();
      if (!live.length) { if (!job.emptyT) job.emptyT = t; if (t - job.emptyT > 1.5) { won = true; break; } await sleep(100); continue; } job.emptyT = 0;
      const hit = live.filter(b => b.state !== 'burrow' && b.state !== 'hide'); // dug in or hiding: wait it out, ready
      for (const k of ['rick', 'morty']) {
        if (!this.runs(k)) continue;
        const m = ctx.findMob(k); if (!m || m.arriving) continue;
        const s = st[k] || (st[k] = { cd: 0.6 + (k === 'morty' ? 0.7 : 0), sig: t + (k === 'rick' ? 5 : 7), side: k === 'rick' ? 1 : -1, nextWalk: 0, bark: t + 3 + Math.random() * 4, pend: [], flurry: false, dodge: 0 });
        m.pose = 'fight';
        // timed hits from the move that's playing
        for (const h of [...s.pend]) if (t >= h.at) { s.pend.splice(s.pend.indexOf(h), 1); h.fn(); }
        if (!hit.length) { m.cmd = null; continue; }
        const pyl = hit.filter(b => b.type === 'pylon'), bosses = hit.filter(b => b.boss || b.type === 'doom' || b.type === 'golem' || b.type === 'queen' || b.type === 'wyrm');
        const pool = pyl.length ? pyl : bosses.length ? bosses : hit;
        const tg = pool.reduce((a, b) => (Math.hypot(a.pos.x - m.pos.x, a.pos.z - m.pos.z) < Math.hypot(b.pos.x - m.pos.x, b.pos.z - m.pos.z) ? a : b));
        const th = tg.h || 2, aim = { x: tg.pos.x, y: tg.pos.y + th * 0.55, z: tg.pos.z }; m.aimAt = aim;
        const dx = tg.pos.x - m.pos.x, dz = tg.pos.z - m.pos.z, d = Math.hypot(dx, dz), face = Math.atan2(dx, dz);
        const big = tg.w ? tg.w / 2 : 1.2, range = (k === 'rick' ? 8 : 6) + big;
        if (m.move) { m.yaw = face; m.cmd = null; continue; } // planted while a move plays
        s.cd -= 0.1;
        // too close to something that hits hard: dodge
        if (d < big + 2.2 && t > s.dodge && !s.flurry) { s.dodge = t + 3.5; m.yaw = face; ctx.move(m, k === 'rick' ? 'rick_blink' : 'morty_dodge'); if (k === 'rick') ctx.fxAt(m.pos.x, m.pos.y + 1, m.pos.z, 'portal'); else sfx('morty_yelp', { at: m.pos }); continue; }
        // Morty's signature: run in close, then the flurry
        if (k === 'morty' && t > s.sig && !pyl.length) s.flurry = true;
        const want = s.flurry ? big + 1.6 : range, canHit = s.cd <= 0 && d <= range + 6 && !(s.flurry && d > big + 2.8);
        if (!canHit) { // circle round it at their own distance; portal-hop if the ground won't let them
          if (t > s.nextWalk) {
            s.nextWalk = t + 0.6 + Math.random() * 0.5; const ang = Math.atan2(m.pos.x - tg.pos.x, m.pos.z - tg.pos.z) + s.side * (s.flurry ? 0 : 0.35);
            if (Math.random() < 0.08) s.side *= -1;
            const gx = tg.pos.x + Math.sin(ang) * want, gz = tg.pos.z + Math.cos(ang) * want;
            if (s.last && m.pos.distanceTo(s.last) < 0.3 && Math.abs(d - want) > 2 && !s.hopping) { s.hopping = true; this.agents[k].hop(m, gx, gz, 0.5).finally(() => { s.hopping = false; }); }
            else m.cmd = { kind: 'walk', x: gx, z: gz, run: true, stop: 0.7 };
            s.last = m.pos.clone();
          }
          continue;
        }
        m.cmd = null; m.yaw = face;
        let mv;
        if (k === 'rick') mv = t > s.sig ? 'rick_drop' : Math.random() < 0.3 ? 'rick_flask' : 'rick_blast';
        else mv = s.flurry && d < big + 2.6 ? 'morty_flurry' : 'morty_shot';
        if (mv === 'rick_drop') s.sig = t + 9 + Math.random() * 4;
        if (mv === 'morty_flurry') { s.flurry = false; s.sig = t + 10 + Math.random() * 4; }
        ctx.move(m, mv);
        // each move's wind-up sound, from where they stand
        if (mv === 'rick_blast') sfx('rick_blast', { at: m.pos });
        else if (mv === 'rick_flask') { sfx('flask_toss', { at: m.pos }); if (Math.random() < 0.6) sfx('burp', { at: m.pos, delay: 0.9 }); }
        else if (mv === 'rick_drop') sfx('portal_gun', { at: m.pos });
        else if (mv === 'morty_shot') sfx('morty_shot', { at: m.pos });
        else if (mv === 'morty_flurry') { sfx('morty_yelp', { at: m.pos }); sfx('morty_flurry', { at: m.pos, delay: 0.25 }); }
        const info = rmMove(mv), times = info ? info.hits : [0.4], dmg = dmgOf[mv] || [4];
        s.cd = (info ? info.dur : 1) + (k === 'rick' ? 0.35 : 0.6) + Math.random() * 0.3;
        times.forEach((ht, i) => s.pend.push({ at: t + ht, fn: () => {
          if (tg.deadT >= 0) return;
          const hand = { x: m.pos.x + Math.sin(m.yaw) * 0.7, y: m.pos.y + 1.3, z: m.pos.z + Math.cos(m.yaw) * 0.7 };
          if (mv === 'rick_drop' && i === 0) { sfx('rick_drop', { at: aim }); ctx.fxAt(aim.x, tg.pos.y + th + 3.2, aim.z, 'portal'); ctx.beam(hand, { x: aim.x, y: tg.pos.y + th + 3.2, z: aim.z }, [0.6, 1, 0.3], 0.14); }
          else if (mv === 'rick_drop') { ctx.boom(aim.x, aim.y + 0.5, aim.z, [0.7, 0.7, 0.75]); ctx.boom(aim.x, aim.y, aim.z); ctx.shake(0.35); sfx('slam', { at: aim, k: 1.3 }); }
          else if (mv === 'rick_flask') { ctx.boom(aim.x, aim.y, aim.z, [0.4, 1, 0.9]); sfx('flask_smash', { at: aim }); }
          else if (mv === 'morty_flurry') { ctx.fxAt(aim.x, aim.y, aim.z, 'sparks'); sfx('punch', { at: aim, pitch: 1 + i * 0.12 }); }
          else { ctx.beam(hand, aim, k === 'rick' ? [0.55, 1, 0.3] : [1, 0.9, 0.3], k === 'rick' ? 0.2 : 0.15); ctx.fxAt(aim.x, aim.y, aim.z, 'sparks'); sfx('proj_hit', { at: aim }); }
          ctx.hitBoss(tg, dmg[i] || dmg[0], m.pos); hits[k]++;
        } }));
        if (t > s.bark && Math.random() < 0.5) { s.bark = t + 7 + Math.random() * 6; const line = pick(BARK[k]); ctx.say(m, line); ctx.netSay(m.id, line); }
      }
      await sleep(100);
    }
    for (const k of ['rick', 'morty']) { const m = ctx.findMob(k); if (!m) continue; m.pose = ''; m.aimAt = null; m.cmd = null; if (won && this.runs(k)) { ctx.move(m, k + '_win'); const l = k === 'rick' ? pick(["And THAT'S how you do it. *burp*", 'Too easy. Next.', 'Another one for the trophy shelf.']) : pick(['We won! We actually won!', 'Oh man, oh man, we did it!', "Haha! Yes! Did you see that, Rick?!"]); ctx.say(m, l); ctx.netSay(m.id, l); } }
    return won ? `it is down (Rick landed ${hits.rick} hits, Morty ${hits.morty})` : job.stop ? 'you stopped fighting' : 'the fight ran too long; the boss is still up';
  }
  stepDone(who, pid, title, next) {
    const line = `${who} just completed the Journey objective "${title}"${next ? `; their next goal is "${next}"` : ' and finished the whole Journey'}.`;
    let woke = false;
    for (const k of ['rick', 'morty']) {
      const a = this.agents[k]; if (!this.runs(k) || !a.mob()) continue;
      a.hear('[game]', line, false);
      if (!woke && this.live && !a.busy && !a.wake && this.with(k)) { a.wake = `${who} just finished a Journey objective ("${title}"): react in one quick line and help with the next one`; woke = true; }
    }
  }
  met() { return !this.ctx.metRM || this.ctx.metRM(); } // the intro (or their garage) introduces them; before that they're strangers
  saveWith() { localStorage.setItem(WITH, JSON.stringify([...this.companions])); }
  // Rick and/or Morty travelling with the player: they appear next to them in whatever world they're in.
  // In multiplayer each of them follows whoever talked to them last, into any world. Their brain (and their Claude
  // conversation) moves to the game of whoever runs that world's creatures (see runs / handoff).
  // They live on their own island (Junkhalo) and only come along when asked (take_player_to with bring), in multiplayer too.
  with(id) { return this.companions.has(id); }
  companionSpots(dim, pl) {
    if (dim === 'space' || !pl.length) return []; // on Junkhalo too: phoned from across their own planet, they still come to you
    if (!this.met()) return [];
    return ['rick', 'morty'].filter(k => this.with(k) && this.runs(k)).map(k => { const f = this.agents[k].fp() || pl[0]; return { type: 'alien', vid: k, woolIdx: ALIENS[k].col, x: Math.floor(f.pos ? f.pos.x : f.x) + (k === 'rick' ? -3 : 3), z: Math.floor(f.pos ? f.pos.z : f.z) + 3 }; });
  }
  // ---- multiplayer: who runs Rick / Morty ----
  // a.w is the world they're in. Whoever leads that world (runs its mobs) also runs them. Everyone knows a.w.
  runs(k) { const a = this.agents[k]; if (!this.ctx.online()) return true; if (!a.w) a.w = this.with(k) && this.ctx.isHost() ? this.ctx.dim() : 'rick'; /* everyone knows they start at home on Junkhalo (a friend's old "travelling with me" note can't move them in someone else's game) */ return !!a.w && a.w === this.ctx.dim() && this.ctx.isLead(); }
  resetNet() { for (const a of Object.values(this.agents)) { a.w = null; a.focus = 'me'; a.lostT = 0; } } // new online game: learn where they are
  absId(f) { return f === 'me' ? this.ctx.myId() : f; }
  relId(f) { return f === this.ctx.myId() ? 'me' : f; }
  // Send them (brain, focus and conversation) to world w: whoever leads it picks them up.
  handoff(a, w) {
    const m = this.ctx.findMob(a.id); if (m && this.runs(a.id)) this.ctx.removeMob(m);
    a.w = w; a.busy = false; a.wake = null;
    this.ctx.netSend({ t: 'rmhand', id: a.id, w, f: this.absId(a.focus), msgs: a.messages, inbox: a.inbox });
  }
  onHand(o) {
    const a = this.agents[o.id]; if (!a) return;
    a.w = String(o.w); a.focus = this.relId(o.f);
    let msgs = Array.isArray(o.msgs) ? o.msgs : [];
    // A turn cut off mid-way: drop a dangling tool call so the conversation can carry on.
    while (msgs.length && msgs[msgs.length - 1].role === 'assistant' && Array.isArray(msgs[msgs.length - 1].content) && msgs[msgs.length - 1].content.some(b => b.type === 'tool_use')) msgs = msgs.slice(0, -1);
    a.messages = msgs; a.inbox = Array.isArray(o.inbox) ? o.inbox.slice(-12) : []; a.busy = false; a.nextT = 3;
    if (a.inbox.some(h => h.direct)) a.wake = 'you just portaled after the player who talked to you; answer what they said';
  }
  onState(o) {
    const a = this.agents[o.id]; if (!a) return; const w = String(o.w);
    // We guessed they were home on Junkhalo but someone has them travelling elsewhere: theirs wins, drop our copy.
    if (this.runs(o.id)) { if (w === a.w || a.w !== 'rick') return; const m = this.ctx.findMob(a.id); if (m) this.ctx.removeMob(m); }
    a.w = w; a.focus = this.relId(o.f);
  }
  // Before you leave a world: Rick/Morty you run go where their player is going (or stay for whoever leads next).
  beforeLeave(to) {
    if (!this.ctx.online()) return;
    for (const a of Object.values(this.agents)) if (this.runs(a.id) && this.with(a.id)) this.handoff(a, a.focus === 'me' ? to : this.ctx.worldOf(a.focus) || a.w);
  }
  netTick(dt) {
    if (!this.ctx.online()) return;
    this.stT = (this.stT || 0) - dt; const tick = this.stT <= 0; if (tick) this.stT = 2;
    for (const a of Object.values(this.agents)) {
      if (this.runs(a.id)) {
        // Their player went to another world: portal after them.
        const fw = this.ctx.worldOf(a.focus);
        if (fw && fw !== a.w && this.with(a.id)) { const m = this.ctx.findMob(a.id); if (m) this.ctx.portalFx(m.pos.x, m.pos.y, m.pos.z); this.handoff(a, fw); continue; }
        if (tick) this.ctx.netSend({ t: 'rmst', id: a.id, w: a.w, f: this.absId(a.focus) });
      } else if (this.ctx.isHost() && tick && a.w) {
        // Nobody left in their world (that player quit): the host takes them back.
        if (!this.ctx.worldHasPlayers(a.w)) { if ((a.lostT = (a.lostT || 0) + 2) >= 6) { a.lostT = 0; a.w = this.with(a.id) ? this.ctx.dim() : 'rick'; a.focus = 'me'; a.messages = []; } }
        else a.lostT = 0;
      }
    }
  }
  // Your own key, if it's a real API key that works; otherwise the game's built-in server.
  get ownKey() { return this.cfg.key && this.cfg.key.startsWith('sk-ant-api') && !this.keyBad ? this.cfg.key : ''; }
  get proxy() { return !this.ownKey && !!PROXY_URL; }
  get live() { return (!!this.cfg.key || this.proxy) && this.failT <= 0; }
  briefOutage() { return (!!this.cfg.key || this.proxy) && this.failT > 0 && this.failT < 1e8; }
  memory(id) { try { return (JSON.parse(localStorage.getItem(MEM) || '{}')[id] || []); } catch { return []; } }
  remember(id, note) { let all = {}; try { all = JSON.parse(localStorage.getItem(MEM) || '{}'); } catch { } all[id] = [...(all[id] || []), note].slice(-20); localStorage.setItem(MEM, JSON.stringify(all)); }
  log(who, text, share = false) {
    if (share && this.ctx.online()) this.ctx.netLog(who, text);
    this.recent.push(`${who}: "${text}"`); if (this.recent.length > 60) this.recent.shift();
    const el = this.logEl; if (!el) return; const d = document.createElement('div'); d.className = 'rmLine ' + who.toLowerCase(); d.textContent = `${who}: ${text}`; el.appendChild(d); while (el.children.length > 8) el.firstChild.remove(); el.scrollTop = 1e9;
  }
  // The limit counts per hour and only stops their idle chatter: when you ask for something they always answer.
  canCall(asked) { const now = performance.now(); if (!this.capT || now - this.capT > 3600e3) { this.capT = now; this.calls = 0; this.capWarned = false; }
    if (asked) return this.calls < this.cfg.cap * 5; if (this.calls >= this.cfg.cap) { if (!this.capWarned) { this.capWarned = true; this.ctx.toast(`Rick & Morty hit the hourly limit of ${this.cfg.cap} idle Claude calls. They still answer when you talk to them.`); } return false; } return true; }
  // Load the official Anthropic SDK in the browser only when a key is set (nothing is downloaded otherwise).
  async client() {
    const ck = this.ownKey || (PROXY_URL ? 'proxy' : this.cfg.key); if (!ck) return null;
    if (this._c && this._ck === ck && this._px === (this.px || 0)) return this._c;
    this._px = this.px || 0;
    if (!this.SDK) this.SDK = (await import(SDK_URL)).default;
    // Through the proxy the key is a placeholder: the server swaps in the real one.
    this._c = new this.SDK(ck !== 'proxy' ? { apiKey: ck, dangerouslyAllowBrowser: true } : { apiKey: 'proxy', baseURL: PROXY_URLS[this.px || 0], dangerouslyAllowBrowser: true }); this._ck = ck;
    return this._c;
  }
  // The game's shared server: Sonnet 5.5, and Opus 5.5 for big builds. With your own key, the model you picked.
  modelFor(big) { return this.proxy ? 'claude-haiku-5-5' : this.cfg.model; } // Haiku for everything: fast and cheap; it thinks harder when it matters
  // Multiplayer friends (often on school networks that block Claude) ask the host's game to make the call for them.
  relay() { return this.ctx.online() && !this.ctx.isHost(); }
  async call(id, messages, model = this.modelFor(false), big = false) {
    if (this.relay()) return this.relayCall(id, messages, big);
    this.calls++; this.updateStatus();
    return this.rawCall(id, messages, model, big);
  }
  relayCall(id, messages, big) {
    this.calls++; this.updateStatus();
    const rid = Math.random().toString(36).slice(2, 10); this.pend = this.pend || new Map();
    return new Promise((res, rej) => {
      const t = setTimeout(() => { this.pend.delete(rid); const e = new Error('the host took too long to answer'); e.relay = true; rej(e); }, 75000);
      this.pend.set(rid, { res, rej, t });
      this.ctx.netSend({ t: 'rmcall', rid, id, messages, big: !!big });
    });
  }
  // Host: make a friend's call with this computer's connection and send the answer back to them.
  async onCall(m, from) {
    const reply = o => this.ctx.netTo(from, { t: 'rmres', rid: m.rid, ...o });
    if (!['rick', 'morty'].includes(m.id) || !Array.isArray(m.messages)) return reply({ err: { status: 400, message: 'bad request' } });
    if ((this.relayed = (this.relayed || 0) + 1) > 4000) return reply({ err: { status: 429, message: 'the host has made too many calls this session' } });
    try { const r = await this.rawCall(m.id, m.messages, this.modelFor(!!m.big), !!m.big); reply({ res: { content: r.content, stop_reason: r.stop_reason } }); }
    catch (e) { reply({ err: { status: e && e.status || 0, message: String(e && e.message || e).slice(0, 300) } }); }
  }
  onRes(m) {
    const p = this.pend && this.pend.get(m.rid); if (!p) return;
    this.pend.delete(m.rid); clearTimeout(p.t);
    if (m.res) p.res(m.res); else { const e = new Error(m.err && m.err.message || 'the host could not reach Claude'); e.relay = true; e.status = m.err && m.err.status; p.rej(e); }
  }
  async rawCall(id, messages, model, big) {
    const c = await this.client();
    const params = {
      model, max_tokens: big ? 8192 : 4096, system: WORLD + '\n\n' + PERSONA[id] + '\n\n' + IDENTITY[id], tools: TOOLS, messages,
      thinking: { type: 'adaptive', block_binding: { prefix_mismatch_behavior: 'drop_block' } }, // they think before acting; old pictures get trimmed from history, so stale thinking is dropped instead of failing
      output_config: { effort: big ? 'high' : model.includes('haiku') ? (this.effortNow || 'medium') : big ? 'medium' : 'low' }, // Haiku thinks properly on real requests; idle turns stay quick
      cache_control: { type: 'ephemeral' },     // the system prompt + tools + history are reused every call
    };
    // Opus/Sonnet: if a safety check declines a turn, the API retries it on a fallback model instead of stopping.
    if (model.includes('haiku')) return c.beta.messages.create({ ...params, betas: ['thinking-binding-controls-2026-08-01'] }); // keeps its thinking between steps; no server-side fallback on Haiku
    return c.beta.messages.create({ ...params, betas: ['server-side-fallback-2026-07-01', 'thinking-binding-controls-2026-08-01'], fallbacks: 'default' });
  }
  fail(e) {
    const S = this.SDK;
    if (e && e.relay) { this.failT = e.status === 429 ? 8 : 6; this.status('Through the host: ' + e.message); return; }
    if (S && (e instanceof S.AuthenticationError || e instanceof S.PermissionDeniedError) && this.ownKey && PROXY_URL) {
      // Your key doesn't work: switch to the game's built-in server instead of going quiet.
      this.keyBad = true; this._c = null; this.failT = 0; this.ctx.toast('Your Claude key was rejected, so Rick and Morty use the game\'s built-in Claude.'); this.status('Your key was rejected; using the built-in server. Forget it or load a working key.');
    } else if (S && e instanceof S.AuthenticationError) { this.failT = 1e9; this.ctx.toast('Claude rejected the API key. Check it in Settings.'); this.status('Key rejected (401). Check it and save again.'); }
    else if (S && e instanceof S.PermissionDeniedError) { this.failT = 1e9; this.ctx.toast('That API key is not allowed to use this model.'); this.status('Permission denied for ' + this.cfg.model); }
    else if (S && e instanceof S.RateLimitError) { this.failT = 8; this.status('Busy for a moment; trying again in a few seconds.'); }
    else if (S && e instanceof S.APIConnectionError && this.proxy && (this.px || 0) < PROXY_URLS.length - 1) {
      this.px = (this.px || 0) + 1; this._c = null; this.failT = 1; this.status('Main server blocked here; trying the backup address.'); // e.g. a school blocking workers.dev
    }
    else if (S && e instanceof S.APIError && !(e instanceof S.APIConnectionError)) { this.failT = 10; this.status(`Claude API error ${e.status}: ${e.message}`.slice(0, 160)); if (e.status === 400 && /credit/i.test(e.message)) this.ctx.toast('Your Claude Console account is out of credits.'); }
    else {
      this.failT = 20; this.status('Could not reach Claude: ' + (e && e.message || e));
      // Usually a school or work network blocking esm.sh or workers.dev: say so once, instead of quietly going dumb.
      if (!this.netWarned) { this.netWarned = true; this.ctx.toast('Rick & Morty can\'t reach Claude (this network may block it), so they\'re using simple lines for now.'); }
    }
    console.warn('[rick&morty]', e);
  }
  // Player talks: a direct line wakes the addressed agent right away; the other one overhears.
  // from: { id, name } of the speaker ('me' is the player at this computer). Clients forward to the host, which runs the agents.
  playerSays(text, to, from = { id: 'me', name: this.ctx.playerName() }) {
    if (!['rick', 'morty', 'both'].includes(to)) to = 'rick';
    if (!this.met()) { if (this.ctx.introduce) this.ctx.introduce(); return; } // first call: they portal in and introduce themselves
    for (const k of (to === 'both' ? ['rick', 'morty'] : [to])) this.agents[k].lastTalk = performance.now();
    const who = to === 'both' ? ['rick', 'morty'] : [to], line = (to === 'both' ? '' : `(to ${this.agents[to].name}) `) + text;
    // Online, every game hears every line; whoever runs Rick / Morty (wherever they are) acts on it. Talking to one
    // of them makes them follow you, into your world if you're somewhere else.
    this.log(from.id === 'me' ? 'You' : from.name, line);
    if (from.id === 'me' && this.ctx.online()) this.ctx.sendTalk(text, to);
    for (const k of ['rick', 'morty']) {
      if (!this.runs(k)) continue;
      const a = this.agents[k], direct = who.includes(k), m = this.ctx.findMob(k), q = this.players().find(x => x.id === from.id);
      const far = direct && (!m || !q || q.pos.distanceTo(m.pos) > 40);
      a.hear(far ? `${from.name} (calling you on your phone from far away)` : from.name, text, direct); if (direct) a.focus = from.id;
      if (far) { this.companions.add(k); this.saveWith(); this.ctx.spawnSoon && this.ctx.spawnSoon(); } // they come to whoever called: portal in next to them (update / netTick / the spawner do the trip)
      if (direct && !this.live && a.job) a.interrupt(from.name); // offline: a quest pauses so they can answer
      if (direct && this.live) { if (a.busy) { a.interrupt(from.name); continue; } a.nextT = 0; a.wake = far ? `${from.name} just called you on your phone, so you portaled in next to them. Answer and do what they asked.` : 'the player just talked to you'; }
    }
  }
  hurt(m, from = { id: 'me', name: this.ctx.playerName() }) {
    const a = this.agents[m.rm]; if (!a) return;
    if (!this.runs(m.rm)) { if (from.id === 'me') this.ctx.sendHurt(m.rm); return; }
    a.focus = from.id; a.hear('(event)', `${from.name} just punched you!`, true);
    if (this.live) { a.nextT = 0; a.wake = 'you just got punched by the player'; } else a.speak(m.rm === 'rick' ? 'Ow! Do that again and you\'re getting portaled into a sun.' : 'Ow! W-why would you do that?!');
  }
  update(dt) {
    this.failT -= dt;
    for (const a of Object.values(this.agents)) { a.giveCD -= dt; a.healCD -= dt; }
    this.netTick(dt);
    const home = this.home();
    this.maybeBanter(dt);
    for (const a of Object.values(this.agents)) {
      const m = a.mob(); if (!m) continue;
      const p = a.fp();
      if (p && !m.errand && (!home || this.with(a.id))) { // at home they mind the garage, unless you called them
        if (!this.with(a.id)) { if (!a.busy) this.ctx.removeMob(m); continue; } // left behind in a save: send them home
        // Keep up with the player: portal over if they got far away, otherwise walk after them.
        const d = p.pos.distanceTo(m.pos);
        if (!m.arrived) { m.arrived = true; this.ctx.portalIn(m); } // they step out of a portal, not out of thin air
        if (!this.met()) { if (!a.busy) this.ctx.removeMob(m); continue; }
        if (!a.lastTalk) a.lastTalk = performance.now();
        // Nobody's asked them anything for 5 minutes (and nothing's going on): they head home instead of shadowing you forever.
        if (!a.busy && !this.fightJob && !this.hold && performance.now() - a.lastTalk > 300000) { a.lastTalk = performance.now(); a.busy = true; a.speak(a.id === 'rick' ? 'I\'m heading back to the garage. Call me if something explodes.' : 'I-I\'m gonna head home! Press P if you need us!'); setTimeout(() => a.exec('go_home', {}).finally(() => { a.busy = false; }), 1800); continue; }
        if (d > 72 && performance.now() - (m.hopAt || 0) > 30000) { m.hopAt = performance.now(); const x = p.pos.x + (a.id === 'morty' ? 3 : -3), z = p.pos.z + 2; this.ctx.portalFx(m.pos.x, m.pos.y, m.pos.z); m.pos.set(x, this.ctx.groundY(x, z) + 1.05, z); m.vel.set(0, 0, 0); m.cmd = null; this.ctx.portalIn(m, p.pos); }
        else if ((!m.cmd || m.cmd.done || (d > 20 && m.cmd.kind === 'follow' && !m.cmd.run)) && d > (a.id === 'rick' ? 9 : 7)) m.cmd = { kind: 'follow', target: () => a.fp(), dur: 6, run: d > 14 }; // they hang back a bit and catch up, not glued to you
      }
      if (this.hold) continue; // a cutscene is directing them
      if (!this.live) { a.offline(dt); continue; }
      if (a.busy) continue;
      if (a.holdSaid) { a.holdSaid = false; if (!a.wake && a.inbox.some(h => h.direct)) a.wake = 'the player talked to you a moment ago and is waiting for your answer'; } // Claude is back: answer what was missed
      const near = !!p && p.pos.distanceTo(m.pos) < 64;
      if (a.wake) { const r = a.wake; a.wake = null; a.turn(r); continue; }
      if (!this.cfg.auto || !near || this.ctx.paused()) continue;
      if ((a.nextT -= dt) <= 0) a.turn('time passes, what do you do?');
    }
  }
  // Every couple of minutes, when they're together and a player is around, one of them starts a little exchange.
  maybeBanter(dt) {
    if ((this.banterT = (this.banterT ?? 70) - dt) > 0) return;
    this.banterT = 100 + Math.random() * 90;
    const R = this.agents.rick, M = this.agents.morty, r = R.mob(), m = M.mob(); if (!r || !m || this.ctx.paused()) return;
    const ps = this.players(); if (r.pos.distanceTo(m.pos) > 14 || !ps.some(p => p.pos.distanceTo(r.pos) < 32)) return;
    const a = Math.random() < 0.55 ? R : M, b = a === R ? M : R;
    if (!this.live) { // scripted pair without a key
      const [x, y] = pick(BANTER[a.id]); a.speak(x); setTimeout(() => b.mob() && b.speak(y), 2600); return;
    }
    if (!this.cfg.auto || R.busy || M.busy || R.wake || M.wake || !this.canCall()) return;
    this.banterLeft = 2; a.wake = `banter: say one quick in-character line to ${b.name} (not to the player) about what's going on around you, then end your turn.`;
  }
  // ---- UI: settings block + chat box ----
  status(t) { if (this.statusEl) this.statusEl.textContent = t; }
  updateStatus() { if (this.statusEl && this.live) this.statusEl.textContent = `Connected · ${this.calls} Claude calls this session (limit ${this.cfg.cap}).`; }
  buildSettings() {
    const panel = document.querySelector('#scrSettings .panel'), done = document.getElementById('btnSettingsDone'); if (!panel || !done) return;
    const box = document.createElement('div'); box.className = 'aiBox';
    box.innerHTML = `<h3>🧪 Rick &amp; Morty AI (Claude)</h3>
      <p class="muted">Rick and Morty live on their own planet in space. Paste a Claude API key to run each of them as a real Claude agent: they think, talk in character, walk around, build, spawn creatures and open portals by themselves. The key is saved only in this browser and sent only to Anthropic. API calls are billed to the Claude Console account that owns the key (a Claude.ai chat subscription does not include API credits). Haiku costs the least. Without a key they run on a simple built-in script.</p>
      <label class="field">API key <input type="password" id="aiKey" placeholder="sk-ant-…" autocomplete="off" spellcheck="false"></label>
      <div class="grid2"><label class="field">Model <select id="aiModel">${AI_MODELS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label>
      <label class="field">Max Claude calls per session <input type="number" id="aiCap" min="10" max="5000" step="10"></label></div>
      <label class="check"><input type="checkbox" id="aiAuto"> Let them act on their own while you're nearby (not only when you talk to them)</label>
      <div class="row"><button id="aiSave">Save key</button><button id="aiTest" class="ghost">Check key</button><button id="aiFile" class="ghost">Load key from file</button><button id="aiForget" class="ghost">Forget key</button><input type="file" id="aiFileIn" accept=".txt,text/plain" hidden></div>
      <p id="aiStatus" class="muted"></p>`;
    panel.insertBefore(box, done);
    const $ = id => document.getElementById(id); this.statusEl = $('aiStatus');
    if (PROXY_URL) this.status(this.ownKey ? 'Using your own key. Forget it to go back to the game\'s built-in Claude server.' : 'Built in: Rick and Morty already run on Claude through the game\'s server. No key needed.');
    $('aiKey').value = this.cfg.key ? '••••••••' + this.cfg.key.slice(-4) : ''; $('aiModel').value = this.cfg.model; $('aiCap').value = this.cfg.cap; $('aiAuto').checked = this.cfg.auto;
    for (const el of box.querySelectorAll('input,select')) el.addEventListener('keydown', e => e.stopPropagation());
    $('aiModel').onchange = () => { this.cfg.model = $('aiModel').value; this.save(); };
    $('aiCap').onchange = () => { this.cfg.cap = clamp(Math.round($('aiCap').value), 10, 5000); this.capWarned = false; this.save(); };
    $('aiAuto').onchange = () => { this.cfg.auto = $('aiAuto').checked; this.save(); };
    $('aiSave').onclick = () => { const v = $('aiKey').value.trim(); if (v && !v.startsWith('••')) { this.cfg.key = v; this.keyBad = false; this.failT = 0; this.save(); $('aiKey').value = '••••••••' + v.slice(-4); this.status('Saved. Rick and Morty are now run by Claude.'); } };
    // A key kept in a text file on your own computer: pick it once and the game remembers the key in this browser.
    $('aiFile').onclick = () => $('aiFileIn').click();
    $('aiFileIn').onchange = async () => {
      const f = $('aiFileIn').files[0]; $('aiFileIn').value = ''; if (!f) return;
      const k = ((await f.text()).match(/sk-ant-[A-Za-z0-9_-]+/) || [])[0];
      if (!k) return this.status('No key found in that file. Put your key (it starts with sk-ant-) on the first line and save it.');
      this.cfg.key = k; this.keyBad = false; this.failT = 0; this.save(); this._c = null; $('aiKey').value = '••••••••' + k.slice(-4); this.status('Key loaded from ' + f.name + '. Rick and Morty are now run by Claude.');
    };
    $('aiForget').onclick = () => { this.cfg.key = ''; this.save(); this._c = null; $('aiKey').value = ''; this.status('Key removed from this browser.'); };
    // Checking a key reads the model's info from the Models API: it costs nothing.
    $('aiTest').onclick = async () => {
      this.status('Checking…');
      try { const c = await this.client(); if (!c) return this.status('Paste and save a key first.'); const mdl = await c.models.retrieve(this.cfg.model); this.failT = 0; this.status(`Key works ✔ (${mdl.display_name || mdl.id}).`); }
      catch (e) { this.fail(e); }
    };
  }
  buildChat() {
    const el = this.chatEl = document.createElement('div'); el.id = 'rmChat'; el.className = 'hidden';
    el.innerHTML = `<div id="rmLog"></div><div class="rmRow"><select id="rmTo"><option value="rick">Rick</option><option value="morty">Morty</option><option value="both">Both</option></select>
      <input id="rmIn" maxlength="300" placeholder="Say something… (Enter to send, Esc to close)" autocomplete="off" spellcheck="false"><button id="rmSend">Send</button><button id="rmClose" class="ghost">✕</button></div>
      <div id="rmHint" class="muted"></div>`;
    document.body.appendChild(el); this.logEl = el.querySelector('#rmLog');
    const inp = el.querySelector('#rmIn'), send = () => { const t = inp.value.trim(); if (!t) return; inp.value = ''; this.playerSays(t, el.querySelector('#rmTo').value); };
    inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') send(); else if (e.key === 'Escape') this.closeChat(); });
    el.querySelector('#rmSend').onclick = send; el.querySelector('#rmClose').onclick = () => this.closeChat();
    el.addEventListener('mousedown', e => e.stopPropagation());
  }
  openChat(to, phone) {
    this.chatTo = to; this.chatOpen = true; this.chatEl.classList.remove('hidden'); this.chatEl.querySelector('#rmTo').value = to;
    this.chatEl.querySelector('#rmHint').textContent = phone ? '📱 Phone: call Rick, Morty or both from anywhere. If they\'re far away or in another world, they portal in to you and help ("come help me build", "portal in", "take me home"...).' : this.ctx.online() ? 'Multiplayer: Rick and Morty follow whoever talked to them last, into any world. Everyone can talk to them from anywhere.' : this.live ? `Claude (${this.proxy ? 'Claude Sonnet 5.5, built in' : AI_MODELS.find(m => m[0] === this.cfg.model)?.[1] || this.cfg.model}) is playing Rick and Morty. Ask them to do anything.` : 'No Claude key: they\'re running on a simple script. Add a key in Settings to make them really smart.';
    this.ctx.releasePointer(); setTimeout(() => this.chatEl.querySelector('#rmIn').focus(), 30);
  }
  closeChat() { if (!this.chatOpen) return; this.chatOpen = false; this.chatEl.classList.add('hidden'); this.chatEl.querySelector('#rmIn').blur(); this.ctx.relock(); }
}
