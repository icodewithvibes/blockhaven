# Blockhaven

A light, online voxel sandbox built to run well on Chromebooks (ARM Mali GPUs, WebGL2). Plain HTML + JavaScript, no build step.

**Play:** https://icodewithvibes.github.io/blockhaven/

## Features
- Ten biomes (plains, forest, birch, swamp, taiga, snowy taiga, desert, badlands, savanna, jungle) with their own trees, plants and ambient particles. Wind sways leaves and grass; water has waves, reflections and flow; a sky dome with sun glow, stars and blocky clouds.
- 32 heroes with 73 skin versions, grouped like folders in the Skin menu. Each hero has a kit of four canon abilities (F, G, C, X): Speed Force, phasing and slowed time for speedsters; web swing, web zip, wall crawl and spider-sense; flight with a visible sonic boom, heat vision and freeze breath; Hulk's mega-leap; and kits for Iron Man, Thor, Storm, Doctor Strange, Captain Marvel, Wolverine, Green Lantern, Ant-Man, Aquaman and more.
- Bosses: the Golem King, the Hive Queen, and Doom in his green-lit citadel (bring 3 Doom Shards). Shared online.
- Structures with treasure chests and secrets: towers, desert temples, jungle hives, stone circles, buried dungeons and libraries.
- Animals that graze, sleep at night, move in herds, stampede, and run from sprinting players; they can be fed, bred, sheared and ridden.
- Something watches from the tree line at night.
- Villages with named villagers who each have a personality, a job, rumors and side quests (fetch and hunt), with a quest tracker.
- Real survival: hunger, air bubbles, tool tiers and durability, mining speeds, farming, cooking, and night creatures (Shades and Thornbacks).
- Crafting on 2×2 and 3×3 grids with a searchable recipe book, plus furnaces. Creative mode has a full block index with tabs and search.
- Shaders graphics: sun shadows, bloom, god rays and tone mapping, tuned for Chromebooks.
- The sky isn't the limit. (Ask around.)
- Classic blocky menus, a pixel font, and an in-game guide (Controls, Heroes, World, Survival, People, Bosses, Secrets).
- Every option lives in on-screen menus: settings, FPS counter, render distance, resolution scale, FPS cap.
- Standard 64×64 and legacy 64×32 skins: upload, paste, drag-and-drop, or load from a URL.
- Creative and survival modes, inventory and crafting, chat.
- Online play, peer-to-peer over WebRTC (PeerJS). One player opens the world to friends and shares the 5-letter code.
- Hero battles online: every punch, beam, projectile, shockwave and construct can hit other players. Health bars over heads, damage numbers, hit markers, a damage-direction ring, front-only blocking, stun/freeze/burn/web effects (stuns have a short immunity after), knockouts with a kill feed and streaks, and a 3-second respawn with a spawn shield. The host can turn it off with /pvp off.

## Controls
WASD move · Space jump / fly up · Shift sneak / fly down · R or double-tap W sprint · F G C X hero abilities · E inventory, crafting, block index · click a villager to talk · T chat · V camera · Esc menu.

Chromebook touchpads: press **Z** to switch between Break and Place mode, so a normal click places blocks and uses things. Alt+click and Q also place.

## Run locally
Serve the folder with any static web server (ES modules don't load from `file://`), for example `npx serve .`.

## Credits
Engine: [three.js](https://threejs.org). Networking: [PeerJS](https://peerjs.com).

The bundled skins in `skins/` were made by their creators on The Skindex (minecraftskins.com):
- Spider-Man (Advanced Suit): https://www.minecraftskins.com/skin/14983961/
- Spider-Man (Iron Spider): https://www.minecraftskins.com/skin/24421775/
- Spider-Man (Classic): https://www.minecraftskins.com/skin/24482261/
- Miles Morales (Classic): https://www.minecraftskins.com/skin/24181603/
- Miles Morales (Marvel's Spider-Man): https://www.minecraftskins.com/skin/24442279/
- Spider-Gwen (Across the Spider-Verse): https://www.minecraftskins.com/skin/23389606/
- Spider-Gwen (Spider-Woman): https://www.minecraftskins.com/skin/24452190/
- Superman (Classic): https://www.minecraftskins.com/skin/24207958/
- Superman (Superman (2025)): https://www.minecraftskins.com/skin/24084390/
- Superman (DCU): https://www.minecraftskins.com/skin/24256768/
- Superman (Cyborg Superman): https://www.minecraftskins.com/skin/15059729/
- Supergirl (Classic): https://www.minecraftskins.com/skin/24207950/
- Supergirl (CW): https://www.minecraftskins.com/skin/21746917/
- Wonder Woman (Classic): https://www.minecraftskins.com/skin/19854535/
- Wonder Woman (Absolute): https://www.minecraftskins.com/skin/22903186/
- Wonder Woman (Justice League Unlimited): https://www.minecraftskins.com/skin/23272288/
- Iron Man (Mark 7): https://www.minecraftskins.com/skin/24366466/
- Iron Man (Mark 85): https://www.minecraftskins.com/skin/24434667/
- Iron Man (Iron Glow): https://www.minecraftskins.com/skin/15168499/
- War Machine (Comics): https://www.minecraftskins.com/skin/24091631/
- Hulk (Hulk SMASH!): https://www.minecraftskins.com/skin/16300420/
- Hulk (Comics): https://www.minecraftskins.com/skin/24054063/
- Hulk (Marvel Rivals): https://www.minecraftskins.com/skin/24317071/
- She-Hulk (Comics): https://www.minecraftskins.com/skin/24067277/
- She-Hulk (MCU): https://www.minecraftskins.com/skin/21070194/
- Black Panther (T'Challa): https://www.minecraftskins.com/skin/17140315/
- Black Panther (Classic): https://www.minecraftskins.com/skin/24452926/
- Black Panther (Shuri): https://www.minecraftskins.com/skin/24032901/
- Captain America (Classic): https://www.minecraftskins.com/skin/20273804/
- Captain America (Comics): https://www.minecraftskins.com/skin/24056193/
- Captain America (Avengers (2012)): https://www.minecraftskins.com/skin/24365187/
- Thor (Love and Thunder): https://www.minecraftskins.com/skin/20545903/
- Thor (MCU): https://www.minecraftskins.com/skin/24218795/
- Thor (Infinity War): https://www.minecraftskins.com/skin/24222458/
- Storm (Classic): https://www.minecraftskins.com/skin/18589386/
- Storm (X-Men '97): https://www.minecraftskins.com/skin/22487002/
- Human Torch (First Steps): https://www.minecraftskins.com/skin/23462215/
- Human Torch (Flame On): https://www.minecraftskins.com/skin/23452400/
- Human Torch (Flame Effects): https://www.minecraftskins.com/skin/24095646/
- Ghost Rider (Classic): https://www.minecraftskins.com/skin/3132577/
- Ghost Rider (Comics): https://www.minecraftskins.com/skin/24135706/
- Ghost Rider (Rider): https://www.minecraftskins.com/skin/22523956/
- Iceman (Classic): https://www.minecraftskins.com/skin/22953593/
- Iceman (X-Men): https://www.minecraftskins.com/skin/22561977/
- Frozone (The Incredibles): https://www.minecraftskins.com/skin/23059552/
- Nightcrawler (X-Men '97): https://www.minecraftskins.com/skin/22481542/
- Nightcrawler (X-Men): https://www.minecraftskins.com/skin/22561979/
- Batman (No Armor): https://www.minecraftskins.com/skin/22045188/
- Batman (Classic): https://www.minecraftskins.com/skin/24378108/
- Batman (Animated Series): https://www.minecraftskins.com/skin/24397792/
- Captain Marvel (Classic): https://www.minecraftskins.com/skin/22739234/
- Captain Marvel (The Marvels): https://www.minecraftskins.com/skin/24016748/
- Doctor Strange (Classic): https://www.minecraftskins.com/skin/22739218/
- Doctor Strange (Comics): https://www.minecraftskins.com/skin/24107934/
- Scarlet Witch (Classic): https://www.minecraftskins.com/skin/21837595/
- Scarlet Witch (Comics): https://www.minecraftskins.com/skin/24182679/
- Wolverine (Comics): https://www.minecraftskins.com/skin/24054924/
- Wolverine (Deadpool & Wolverine): https://www.minecraftskins.com/skin/23803587/
- Deadpool (Classic): https://www.minecraftskins.com/skin/24415328/
- Deadpool (Suited Up): https://www.minecraftskins.com/skin/24222753/
- Green Lantern (Hal Jordan): https://www.minecraftskins.com/skin/24383638/
- Green Lantern (John Stewart): https://www.minecraftskins.com/skin/24344134/
- Green Lantern (Movie (2011)): https://www.minecraftskins.com/skin/24307776/
- Ant-Man (MCU): https://www.minecraftskins.com/skin/19933186/
- Ant-Man (Quantumania): https://www.minecraftskins.com/skin/21371522/
- Aquaman (Classic): https://www.minecraftskins.com/skin/20336228/
- Aquaman (Flashpoint): https://www.minecraftskins.com/skin/21156536/
- The Flash (Classic): https://www.minecraftskins.com/skin/20558523/
- The Flash (CW): https://www.minecraftskins.com/skin/24348856/
- The Flash (Wally West): https://www.minecraftskins.com/skin/24414027/
- Kid Flash (CW): https://www.minecraftskins.com/skin/13551076/
- Reverse-Flash (Reverse Flash): https://www.minecraftskins.com/skin/16904880/
- Quicksilver (Uncanny Avengers): https://www.minecraftskins.com/skin/14785165/
- Venom (Symbiote): https://www.minecraftskins.com/skin/24423797/
- Omni-Man (Classic): https://www.minecraftskins.com/skin/24270988/
- Invincible (Classic): https://www.minecraftskins.com/skin/24212262/
- Conquest (Classic): https://www.minecraftskins.com/skin/24182144/
- Thragg (Grand Regent): https://www.minecraftskins.com/skin/24084761/ (suit recoloured red and grey)
- Cyborg (Titan): https://www.minecraftskins.com/skin/23365535/
- Shazam (Champion): https://www.minecraftskins.com/skin/23357423/
- Killer Frost (Ice Queen): https://www.minecraftskins.com/skin/20871761/
- Rick Sanchez (Lab Coat): https://www.minecraftskins.com/skin/15728560/
- Morty Smith (Yellow Shirt): https://www.minecraftskins.com/skin/24320390/
- Nightwing (Blüdhaven): https://www.minecraftskins.com/skin/24274251/
- Robin (Boy Wonder): https://www.minecraftskins.com/skin/24450656/
- Vision (Synthezoid): https://www.minecraftskins.com/skin/23389803/
- Silver Surfer (Herald): https://www.minecraftskins.com/skin/24444578/
- Doctor Doom (Latverian Armour): https://www.minecraftskins.com/skin/24239962/
- Loki (God of Mischief): https://www.minecraftskins.com/skin/24438609/
- Raven (Hooded Cloak): https://www.minecraftskins.com/skin/23553231/
- The Wasp (Classic): https://www.minecraftskins.com/skin/20218380/
- Namor (King of Atlantis): https://www.minecraftskins.com/skin/23415975/
- Monkey D. Luffy (Straw Hat): https://www.minecraftskins.com/skin/20047802/
- Monkey D. Luffy (Gear 4: Boundman): https://www.minecraftskins.com/skin/21953761/
- Monkey D. Luffy (Gear 5): https://www.minecraftskins.com/skin/22710952/
- Naruto Uzumaki (Shippuden): https://www.minecraftskins.com/skin/15000991/
- Naruto Uzumaki (Sage Mode): https://www.minecraftskins.com/skin/24421489/
- Naruto Uzumaki (Six Paths Sage Mode): https://www.minecraftskins.com/skin/21509991/
- Naruto Uzumaki (Baryon Mode): https://www.minecraftskins.com/skin/21986651/
- Ichigo Kurosaki (Thousand-Year Blood War): https://www.minecraftskins.com/skin/24318522/
- Ichigo Kurosaki (Bankai): https://www.minecraftskins.com/skin/4343111/
- Ichigo Kurosaki (Hollow Mask): https://www.minecraftskins.com/skin/22801705/
- Ichigo Kurosaki (Vasto Lorde): https://www.minecraftskins.com/skin/7236384/
- Ichigo Kurosaki (True Bankai): https://www.minecraftskins.com/skin/24104498/
- Son Goku (Base): https://www.minecraftskins.com/skin/22411448/
- Son Goku (Super Saiyan): https://www.minecraftskins.com/skin/20703565/
- Son Goku (Super Saiyan 4 (Daima)): https://www.minecraftskins.com/skin/23060834/
- Son Goku (Super Saiyan Blue): https://www.minecraftskins.com/skin/20470634/
- Son Goku (Ultra Instinct): https://www.minecraftskins.com/skin/22943370/
- Satoru Gojo (Blindfold): https://www.minecraftskins.com/skin/22765354/
- Satoru Gojo (Six Eyes): https://www.minecraftskins.com/skin/22098181/
- Tanjiro Kamado (Demon Slayer Corps): https://www.minecraftskins.com/skin/15605472/
- Tanjiro Kamado (Demon Slayer Mark): https://www.minecraftskins.com/skin/20063003/
- Izuku Midoriya (Hero Costume): https://www.minecraftskins.com/skin/16120781/
- Izuku Midoriya (Vigilante Deku): https://www.minecraftskins.com/skin/22149598/
- Izuku Midoriya (Full Cowl 100%): https://www.minecraftskins.com/skin/13870099/
- Saitama (Hero Suit): https://www.minecraftskins.com/skin/23796456/
- Saitama (Serious Mode): https://www.minecraftskins.com/skin/24086502/
- Goku (Super Saiyan, world boss): https://www.minecraftskins.com/skin/24320964/
- Viltrumite soldiers (the dead floating round Viltrum), battle damage added for Blockhaven:
  - viltrumite_1: https://www.minecraftskins.com/skin/24329774/
  - viltrumite_2: https://www.minecraftskins.com/skin/24108112/
  - viltrumite_3: https://www.minecraftskins.com/skin/24137280/
  - viltrumite_4 (hair greyed): https://www.minecraftskins.com/skin/24248249/

Pixel font: [Pixelify Sans](https://fonts.google.com/specimen/Pixelify+Sans) (SIL Open Font License).

Blockhaven is an original fan project. It is not affiliated with Mojang or Microsoft, or with the owners of any characters the bundled fan skins depict.
