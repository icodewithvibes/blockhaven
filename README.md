# Blockhaven

A light, online voxel sandbox built to run well on Chromebooks (ARM Mali GPUs, WebGL2). Plain HTML + JavaScript, no build step.

**Play:** https://icodewithvibes.github.io/blockhaven/

## Features
- Chunked voxel world with greedy meshing, ambient occlusion, water, ice, trees and biomes. Renders at ~540p and upscales.
- Every option lives in on-screen menus (no F-keys needed): settings, FPS counter, render distance, resolution scale, FPS cap.
- Standard 64×64 and legacy 64×32 player skins (classic and slim, all overlay layers): upload, paste, drag-and-drop, or load from a URL.
- Superpowers picked in the Skin menu, with effect colours taken from your skin: Speedster, Flight, Super Strength, Pyro, Cryo, Blink, Storm.
- Bundled hero skins that also set the matching power with one click.
- Animals (hens, boars, yaks, sheep, bunnies) that graze, flee, follow, breed, lay eggs, hatch, and can be sheared or ridden.
- Creative and survival modes, inventory and crafting, chat.
- Online play, peer-to-peer over WebRTC (PeerJS). One player opens the world to friends and shares the 5-letter code.

## Controls
WASD move · Space jump / fly up · Shift sneak / fly down · R or double-tap W sprint · F use power · E inventory · T chat · V camera · Esc menu.

## Run locally
Serve the folder with any static web server (ES modules don't load from `file://`), for example `npx serve .`.

## Credits
Engine: [three.js](https://threejs.org). Networking: [PeerJS](https://peerjs.com).

The bundled skins in `skins/` were made by their creators on The Skindex (minecraftskins.com):
- The Flash: https://www.minecraftskins.com/skin/20558523/
- Reverse Flash ("Reverse Flash Gamer"): https://www.minecraftskins.com/skin/16904880/
- Quicksilver: https://www.minecraftskins.com/skin/14785165/
- Cyborg Superman: https://www.minecraftskins.com/skin/15059729/
- Superman: https://www.minecraftskins.com/skin/24207958/
- Iron Glow: https://www.minecraftskins.com/skin/15168499/
- Hulk ("Hulk SMASH!"): https://www.minecraftskins.com/skin/16300420/
- Thor: https://www.minecraftskins.com/skin/20545903/
- Black Panther: https://www.minecraftskins.com/skin/17140315/
- Captain America: https://www.minecraftskins.com/skin/20273804/
- Human Torch: https://www.minecraftskins.com/skin/23462215/
- Ghost Rider: https://www.minecraftskins.com/skin/3132577/
- Iceman: https://www.minecraftskins.com/skin/22953593/
- Frozone: https://www.minecraftskins.com/skin/23059552/
- Nightcrawler: https://www.minecraftskins.com/skin/22481542/
- Spider-Man (Advanced Suit): https://www.minecraftskins.com/skin/14983961/
- Batman: https://www.minecraftskins.com/skin/22045188/
- Wonder Woman: https://www.minecraftskins.com/skin/19854535/

Blockhaven is an original fan project. It is not affiliated with Mojang or Microsoft, or with the owners of any characters the bundled fan skins depict.
