// Worlds you can only reach through a portal gun (there is no planet for them in space).
//   c137:   Earth C-137, Rick and Morty's real home: a quiet suburban street, their family house and the garage lab.
//   cronen: the same street after a love potion went very wrong: flesh everywhere, houses torn open.
import { B } from './blocks.js';
import { hash3 } from './noise.js';

const CS = 16, H = 80, G0 = 34;             // ground level
const ROAD = [10, 16], WALK = [[8, 9], [17, 18]]; // the street runs east-west through the landing spot (0.5, 13.5)
const LOT = 24, DEPTH = 12;                // a house every 24 blocks, each 12 deep
export const DIMS = {
  c137: { name: 'Earth C-137', sky: 0x86c4f0, sun: [1.05, 1.0, 0.95], g: 1,
    hello: 'Earth C-137. Rick and Morty\'s real home. That\'s their house with the open garage.' },
  cronen: { name: 'Cronenberg World', sky: 0x7a3a2a, sun: [1.1, 0.8, 0.7], g: 1, day: 0.75,
    hello: 'Cronenberg World. The same street... after a love potion went very, very wrong. Don\'t touch anything.' },
};

export function dimHeight(world, x, z) {
  const n = world.n1, far = Math.max(0, Math.abs(z - 13) - 34) / 30;
  let h = G0 + (far > 0 ? Math.min(1, far) * (n.n2(x / 60, z / 60) * 6 + 3) : 0);
  if (world.dim === 'cronen') h += Math.abs(n.n2(x / 9, z / 9)) * (0.5 + Math.min(1, far) * 3); // lumpy, everywhere
  return Math.max(4, Math.min(H - 8, Math.floor(h)));
}

export function generateDim(world, cx, cz) {
  const data = new Uint8Array(CS * CS * H), ox = cx * CS, oz = cz * CS, s = world.seed, cr = world.dim === 'cronen';
  const set = (x, y, z, id) => { if (y > 0 && y < H) data[(y * CS + z) * CS + x] = id; };
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const wx = ox + x, wz = oz + z, h = dimHeight(world, wx, wz), flesh = world.n2.n2(wx / 14, wz / 14);
    const road = wz >= ROAD[0] && wz <= ROAD[1], walk = WALK.some(([a, b]) => wz >= a && wz <= b);
    for (let y = 0; y <= h; y++) {
      let id = y === 0 ? B.BEDROCK : y < h - 3 ? B.STONE : B.DIRT;
      if (y === h) {
        if (road) id = wz === 13 && ((wx % 6) + 6) % 6 < 3 ? B.WOOL_YELLOW : B.WOOL_BLACK;
        else if (walk) id = B.STONE_BRICK;
        else id = cr ? (flesh > 0.25 ? B.WOOL_RED : flesh < -0.3 ? B.TERRA_BROWN : B.TERRA_RED) : B.GRASS;
        if (cr && (road || walk) && hash3(wx, 5, wz, s) < 0.25) id = B.TERRA_RED; // flesh creeping over the tarmac
      }
      set(x, y, z, id);
    }
    if (road || walk) continue;
    const r = hash3(wx, 70, wz, s), lotX = ((wx % LOT) + LOT) % LOT;
    const inLot = (wz >= ROAD[0] - 2 - DEPTH - 4 && wz <= WALK[1][1] + DEPTH + 5);
    if (!cr && !inLot && r < 0.012) tree(set, x, h, z, hash3(wx, 71, wz, s));
    else if (!cr && inLot && (lotX === 20 || lotX === 21) && r < 0.08) tree(set, x, h, z, hash3(wx, 71, wz, s)); // yard trees between houses
    else if (cr && r < 0.02) blob(set, x, h, z, hash3(wx, 72, wz, s));
    else if (!cr && r > 0.97) set(x, h + 1, z, B.TALL_GRASS);
  }
  // the houses, both sides of the street
  const put = (x, y, z, id) => { x -= ox; z -= oz; if (x >= 0 && z >= 0 && x < CS && z < CS) set(x, y, z, id); };
  for (let i = Math.floor((ox - 20) / LOT); i <= Math.ceil((ox + CS + 20) / LOT); i++) {
    house(put, world, i * LOT, WALK[0][0] - 2, -1, i, cr); // north side, front door facing the street (+z)
    house(put, world, i * LOT, WALK[1][1] + 2, 1, i + 1000, cr);
  }
  return data;
}

function tree(set, x, h, z, k) {
  const t = 4 + Math.floor(k * 3);
  for (let y = 1; y <= t; y++) set(x, h + y, z, B.LOG);
  for (let dy = t - 2; dy <= t + 1; dy++) for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
    const xx = x + dx, zz = z + dz; if (xx < 0 || zz < 0 || xx >= CS || zz >= CS) continue;
    if (Math.abs(dx) + Math.abs(dz) + Math.max(0, dy - t) * 2 <= 3 && !(dx === 0 && dz === 0 && dy <= t)) set(xx, h + dy, zz, B.LEAVES);
  }
}
// A Cronenberg lump: a fleshy mound with a few "eyes" (glow) and the odd bone (white).
function blob(set, x, h, z, k) {
  const n = 2 + Math.floor(k * 3);
  for (let y = 1; y <= n; y++) set(x, h + y, z, y === n && k > 0.6 ? B.GLOW : k > 0.85 && y === 1 ? B.TERRA_WHITE : y % 2 ? B.WOOL_RED : B.TERRA_RED);
}

// One house. front: z of the front wall; dir -1 = it extends north (-z), +1 = south. id seeds its look.
function house(put, world, cx, front, dir, id, cr) {
  if (id === 0) return smithHouse(put, world, cr); // lot 0 on the north side is THE house
  const s = world.seed, k = hash3(id, 11, 3, s), smith = false;
  const walls = smith ? B.TERRA_YELLOW : [B.PLASTER, B.BRICK, B.PLANKS, B.WOOL_WHITE, B.TERRA_WHITE, B.TERRA_ORANGE][Math.floor(k * 6)];
  const roof = smith ? B.ROOF_SLATE : k > 0.5 ? B.ROOF_RED : B.ROOF_SLATE;
  const W = 6, back = front + dir * (DEPTH - 1), z0 = Math.min(front, back), z1 = Math.max(front, back), y0 = G0;
  const broken = (x, y, z) => cr && hash3(x * 3 + y, y, z * 7 + id, s) < 0.18 + (y - y0) * 0.04; // torn open, worse up high
  const P = (x, y, z, b) => { if (b && broken(x, y, z)) b = hash3(x, y + 9, z, s) < 0.3 ? B.WOOL_RED : 0; put(x, y, z, b); };
  // clear the plot, then floor
  for (let z = z0 - 1; z <= z1 + 1; z++) for (let x = cx - W - 1; x <= cx + W + 1 + (smith ? 8 : 0); x++) for (let y = y0 + 1; y < y0 + 14; y++) put(x, y, z, 0);
  for (let z = z0; z <= z1; z++) for (let x = cx - W; x <= cx + W; x++) {
    put(x, y0, z, B.PLANKS);
    const edge = x === cx - W || x === cx + W || z === z0 || z === z1;
    for (let y = y0 + 1; y <= y0 + 4; y++) {
      if (!edge) continue;
      const door = z === front && Math.abs(x - cx) <= 0 && y <= y0 + 2;
      const win = y === y0 + 2 || y === y0 + 3 ? (z === z0 || z === z1 ? Math.abs(x - cx) >= 2 && Math.abs(x - cx) <= 4 : (z - z0) % 4 === 2) : false;
      P(x, y, z, door ? 0 : win ? B.WINDOW : walls);
    }
    put(x, y0 + 5, z, B.PLANKS); // ceiling
  }
  // gable roof along x
  for (let r = 0; r <= W + 1; r++) for (let z = z0 - 1; z <= z1 + 1; z++) {
    const y = y0 + 5 + r; if (r > W) break;
    P(cx - W - 1 + r, y, z, roof); P(cx + W + 1 - r, y, z, roof);
    if (z === z0 - 1 || z === z1 + 1) continue;
    for (let x = cx - W + r; x <= cx + W - r; x++) if (z === z0 || z === z1) P(x, y, z, walls);
  }
  // a path, a mailbox and a bit of fence out front
  for (let i = 1; i <= 2; i++) put(cx, y0, front - dir * i, B.PATH);
  P(cx + 3, y0 + 1, front - dir, B.FENCE); P(cx + 3, y0 + 2, front - dir, smith ? B.WOOL_BLUE : B.WOOL_RED);
  // inside: a couch, a TV, a table, a bed, a kitchen corner
  const iz = v => front + dir * v;
  for (let x = cx - 2; x <= cx + 1; x++) P(x, y0 + 1, iz(4), smith ? B.WOOL_GREEN : B.WOOL_BLUE); // couch
  P(cx - 1, y0 + 1, iz(1), B.WOOL_BLACK); P(cx - 1, y0 + 2, iz(1), B.GLOW); // TV
  P(cx + 4, y0 + 1, iz(7), B.FURNACE); P(cx + 3, y0 + 1, iz(7), B.CRAFTING_TABLE); P(cx + 5, y0 + 1, iz(7), B.CHEST);
  P(cx - 4, y0 + 1, iz(8), B.WOOL_RED); P(cx - 4, y0 + 1, iz(9), B.WOOL_WHITE); // bed
  P(cx - 5, y0 + 2, iz(4), B.LANTERN); P(cx + 5, y0 + 2, iz(3), B.LANTERN);
}

// The Smith family house, lot 0 on the north side of the street (it faces the street, +z). As in the show: a
// two-storey tan suburban house with white trim and a dark shingle roof, a little front porch, and the garage
// attached on the left as you look at it from the street. The garage is Rick's lab: workbench, pegboard,
// shelves of junk, and his flying car parked inside. Living room with the couch facing the TV, kitchen
// and dining table out back, bedrooms upstairs (Morty's, Summer's, Rick's, Beth and Jerry's), a fenced backyard.
function smithHouse(put, world, cr) {
  const s = world.seed, y0 = G0, F = 6, Bk = -5;            // front wall z=6 on the street side, back wall z=-5
  const broken = (x, y, z) => cr && hash3(x * 3 + y, y, z * 7, s) < 0.16 + (y - y0) * 0.035;
  const P = (x, y, z, b) => { if (b && broken(x, y, z)) b = hash3(x, y + 9, z, s) < 0.3 ? B.WOOL_RED : 0; put(x, y, z, b); };
  const WALL = B.TERRA_YELLOW, TRIM = B.WOOL_WHITE, ROOF = B.ROOF_SLATE;
  const X0 = -5, X1 = 7, GX0 = -14, GZ0 = -3;            // house x -5..7, garage x -14..-5
  for (let z = -13; z <= F + 2; z++) for (let x = GX0 - 1; x <= X1 + 2; x++) for (let y = y0 + 1; y < y0 + 16; y++) put(x, y, z, 0);
  // --- the house: two floors ---
  for (let z = Bk; z <= F; z++) for (let x = X0; x <= X1; x++) {
    put(x, y0, z, B.PLANKS); P(x, y0 + 5, z, B.PLANKS);   // ground floor, upstairs floor
    const ex = x === X0 || x === X1, ez = z === Bk || z === F, corner = ex && ez;
    if (!ex && !ez) continue;
    for (let y = y0 + 1; y <= y0 + 9; y++) {
      if (y === y0 + 5) { P(x, y, z, TRIM); continue; }   // white band between the floors
      const fy = y > y0 + 5 ? y - y0 - 5 : y - y0;          // 1..4 on each floor
      let b = corner ? TRIM : WALL;
      const along = ez ? x : z, win = (fy === 2 || fy === 3) && !corner;
      if (win && ez && [-3, -2, 4, 5].includes(along)) b = B.WINDOW;
      if (win && ez && y > y0 + 5 && [1, 2].includes(along)) b = B.WINDOW;
      if (win && ex && [-3, 2].includes(along)) b = B.WINDOW;
      if (z === F && x === 2 && fy <= 2 && y < y0 + 5) b = 0; // front door
      if (z === Bk && x === 4 && fy <= 2 && y < y0 + 5) b = 0; // back door to the yard
      if (x === X0 && z === 2 && fy <= 2 && y < y0 + 5) b = 0; // inside door into the garage
      P(x, y, z, b);
    }
  }
  P(2, y0 + 3, F, TRIM);                                    // over the front door
  // gable roof, ridge running east-west
  for (let r = 0; r <= 6; r++) for (let x = X0 - 1; x <= X1 + 1; x++) {
    const y = y0 + 10 + r; P(x, y, Bk - 1 + r, ROOF); P(x, y, F + 1 - r, ROOF);
    if (x === X0 - 1 || x === X1 + 1) continue;
    for (let z = Bk + r; z <= F - r; z++) if (x === X0 || x === X1) P(x, y, z, z === 0 && r === 2 ? B.WINDOW : WALL);
  }
  for (let x = X0 - 1; x <= X1 + 1; x++) P(x, y0 + 16, 0, ROOF);
  // the front porch: steps, two white posts, a little roof
  for (let x = 0; x <= 4; x++) { put(x, y0, F + 1, B.STONE_BRICK); put(x, y0, F + 2, B.PATH); P(x, y0 + 4, F + 1, ROOF); }
  for (const x of [0, 4]) for (let y = y0 + 1; y <= y0 + 3; y++) P(x, y, F + 1, B.FENCE);
  for (let z = F + 3; z <= 9; z++) put(2, y0, z, B.PATH);   // the walk down to the sidewalk
  P(6, y0 + 1, F + 3, B.FENCE); P(6, y0 + 2, F + 3, B.WOOL_BLUE); // mailbox
  // stairs up, along the west wall, with a hole in the upstairs floor over them
  for (let i = 0; i < 4; i++) { P(X0 + 1, y0 + 1 + i, 4 - i, B.PLANKS); for (let y = y0 + 2 + i; y <= y0 + 4; y++) put(X0 + 1, y, 4 - i, 0); }
  for (let z = 0; z <= 4; z++) put(X0 + 1, y0 + 5, z, 0);
  // downstairs: living room (front), kitchen and dining room (back), split by a half wall
  for (let x = X0 + 2; x < X1; x++) if (x !== 2 && x !== 3) P(x, y0 + 1, 0, B.PLASTER);
  for (let z = 2; z <= 4; z++) P(4, y0 + 1, z, B.TERRA_BROWN);      // the couch, facing the TV on the east wall
  P(4, y0 + 2, 2, B.TERRA_BROWN); P(4, y0 + 2, 4, B.TERRA_BROWN);   // its arms
  P(6, y0 + 1, 3, B.WOOL_BLACK); P(6, y0 + 2, 3, B.GLOW); P(6, y0 + 2, 2, B.WOOL_BLACK); P(6, y0 + 2, 4, B.WOOL_BLACK); // the TV
  P(1, y0 + 1, 4, B.FENCE); P(1, y0 + 2, 4, B.LANTERN);              // a lamp
  [B.FURNACE, B.CRAFTING_TABLE, B.CHEST, B.FURNACE].forEach((b, i) => P(-3 + i, y0 + 1, Bk + 1, b)); // kitchen counter
  P(-3, y0 + 2, Bk + 1, B.LANTERN);
  for (const [x, z] of [[3, -2], [4, -2], [3, -3], [4, -3]]) { P(x, y0 + 1, z, B.FENCE); } // dining table: legs...
  for (const [x, z] of [[3, -2], [4, -2], [3, -3], [4, -3]]) P(x, y0 + 2, z, B.PLANKS);   // ...and top
  // upstairs: four bedrooms off a hallway
  for (let z = Bk + 1; z < F; z++) if (z !== 1) P(1, y0 + 6, z, B.PLASTER), P(1, y0 + 7, z, B.PLASTER), P(1, y0 + 8, z, B.PLASTER);
  for (let x = 1; x < X1; x++) if (x !== 4) P(x, y0 + 6, 0, B.PLASTER), P(x, y0 + 7, 0, B.PLASTER), P(x, y0 + 8, 0, B.PLASTER);
  const bed = (x, z, c) => { P(x, y0 + 6, z, c); P(x, y0 + 6, z + 1, B.WOOL_WHITE); };
  bed(6, 3, B.WOOL_BLUE);    // Morty's room (front right)
  bed(6, -4, B.WOOL_RED);    // Summer's room (back right)
  bed(-3, -4, B.WOOL_GREEN); // Rick's room (back left)
  bed(-1, 4, B.WOOL_YELLOW); bed(0, 4, B.WOOL_YELLOW); // Beth and Jerry's (front left)
  P(5, y0 + 6, 1, B.CRAFTING_TABLE); P(-4, y0 + 6, -1, B.CHEST); P(3, y0 + 6, -4, B.BOOKSHELF);
  // --- the garage: Rick's lab ---
  for (let z = GZ0; z <= F; z++) for (let x = GX0; x <= X0; x++) {
    put(x, y0, z, B.STONE);
    const edge = x === GX0 || z === GZ0;
    for (let y = y0 + 1; y <= y0 + 5; y++) if (edge || (z === F && (x === GX0 || x === X0 || y === y0 + 5))) P(x, y, z, x === GX0 && z === F ? TRIM : WALL);
    if (x !== X0) P(x, y0 + 6, z, ROOF);
  }
  for (let x = GX0 + 1; x < X0; x++) P(x, y0 + 5, F, TRIM); // the rolled-up garage door
  for (let z = GZ0 + 1; z < F; z++) for (let x = GX0 + 2; x <= X0 - 1; x += 4) P(x, y0 + 5, z, B.GLOW); // shop lights
  [B.CRAFTING_TABLE, B.ALIEN_METAL, B.FURNACE, B.CRAFTING_TABLE, B.CHEST, B.ALIEN_METAL, B.CRYSTAL, B.CRAFTING_TABLE].forEach((b, i) => P(GX0 + 1 + i, y0 + 1, GZ0 + 1, b)); // workbench
  for (let i = 0; i < 8; i++) { P(GX0 + 1 + i, y0 + 2, GZ0, i % 3 === 1 ? B.LANTERN : B.PLANKS); P(GX0 + 1 + i, y0 + 3, GZ0, i % 2 ? B.BOOKSHELF : B.PLANKS); } // pegboard of tools
  for (let z = GZ0 + 2; z <= 2; z++) { P(GX0 + 1, y0 + 1, z, B.CHEST); P(GX0 + 1, y0 + 2, z, B.BOOKSHELF); } // shelves of junk
  // his flying car, parked: a silver tub on struts with a glass bubble up front and a fin at the back
  const cz0 = 1, cx0 = -10;
  for (let dx = -2; dx <= 2; dx++) for (let dz = 0; dz <= 4; dz++) {
    if (Math.abs(dx) === 2 && (dz === 0 || dz === 4)) continue;
    P(cx0 + dx, y0 + 2, cz0 + dz, B.ALIEN_METAL);
    if (Math.abs(dx) === 2 || dz === 0 || dz === 4) P(cx0 + dx, y0 + 3, cz0 + dz, dz === 4 ? B.GLASS : B.ALIEN_METAL);
  }
  for (let dx = -1; dx <= 1; dx++) P(cx0 + dx, y0 + 4, cz0 + 3, B.GLASS);
  P(cx0, y0 + 4, cz0, B.ALIEN_METAL); P(cx0, y0 + 5, cz0, B.ALIEN_METAL); P(cx0 - 2, y0 + 2, cz0 + 1, B.GLOW); P(cx0 + 2, y0 + 2, cz0 + 1, B.GLOW);
  for (const [dx, dz] of [[-1, 1], [1, 1], [-1, 3], [1, 3]]) P(cx0 + dx, y0 + 1, cz0 + dz, B.FENCE);
  // the backyard: lawn, a white fence, a tree
  for (let x = GX0; x <= X1 + 1; x++) { P(x, y0 + 1, -13, B.FENCE); }
  for (let z = -13; z <= Bk - 1; z++) { P(GX0, y0 + 1, z, B.FENCE); P(X1 + 1, y0 + 1, z, B.FENCE); }
  for (let y = 1; y <= 5; y++) P(-8, y0 + y, -9, B.LOG);
  for (let dy = 4; dy <= 7; dy++) for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) if (Math.abs(dx) + Math.abs(dz) + Math.max(0, dy - 5) * 2 <= 3 && !(dx === 0 && dz === 0 && dy <= 5)) P(-8 + dx, y0 + dy, -9 + dz, B.LEAVES);
}
