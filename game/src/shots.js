// Staged screenshot scenes. Each builds a real game state with the same
// simulation the player runs, poses it at a decisive moment, and lets the
// shared renderer draw it — in the browser via ?shot=<name>, and in Node
// via tools/render-shots.mjs for the entry's screenshots.

import { createWorld, findSpawn, tideLevelAt, elevationAt, updateClocks, updateNodesAndBuildings, updateParticles, addFloater, announce } from './world.js';
import { createPlayer, updatePlayer } from './player.js';
import { spawnCreatures, updateCreatures } from './creatures.js';
import { giveItem } from './crafting.js';
import { emptyInput } from './input.js';
import { WORLD, TIDE } from './config.js';

function baseState(seed = 7) {
  const state = createWorld(seed);
  state.player = createPlayer(state, findSpawn(state));
  spawnCreatures(state);
  return state;
}

function setClock(state, dayPhase, tidePhase, weather = 'clear') {
  state.dayPhase = dayPhase;
  state.tidePhase = tidePhase;
  state.weather = weather;
  state.tideLevel = tideLevelAt(tidePhase, weather === 'storm');
  state.tideTrend = tidePhase < 0.5 ? 0.001 : -0.001;
  state.time = 42.5;
}

function findSpot(state, accept, nearX, nearY) {
  let best = null;
  let bestD = Infinity;
  for (let y = 80; y < WORLD.height - 80; y += 16) {
    for (let x = 80; x < WORLD.width - 80; x += 16) {
      if (!accept(elevationAt(state, x, y), x, y)) continue;
      const d = Math.hypot(x - nearX, y - nearY);
      if (d < bestD) { bestD = d; best = { x, y }; }
    }
  }
  return best;
}

function addBuilding(state, type, x, y, extra = {}) {
  const hp = { campfire: 60, stiltHut: 220, raft: 160, tideFence: 90, beacon: 300 }[type];
  const b = { type, x, y, hp, ...extra };
  if (type === 'campfire' && b.fuel === undefined) b.fuel = 200;
  state.buildings.push(b);
  return b;
}

function placeCreature(state, type, x, y, extra = {}) {
  const hp = { tidecrab: 14, shorehound: 46, jellydrift: 18, leviathan: 260, gull: 6 }[type];
  const c = {
    type, x, y, hp, maxHp: hp, vx: 0, vy: 0,
    angle: 0, state: 'wander', timer: 2, hurtFlash: 0,
    homeX: x, homeY: y, phase: 1.3, ...extra,
  };
  state.creatures.push(c);
  return c;
}

function step(state, seconds, input = emptyInput()) {
  const dt = 1 / 30;
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) {
    updateClocks(state, dt);
    updatePlayer(state, input, dt);
    updateCreatures(state, dt);
    updateNodesAndBuildings(state, dt);
    updateParticles(state, dt);
  }
}

function stockPack(state, items) {
  for (const [item, n] of Object.entries(items)) giveItem(state, item, n);
}

function campAnchor(state) {
  const spawn = findSpawn(state);
  return findSpot(state, (e) => e > 0.52 && e < 0.60, spawn.x, spawn.y) ?? spawn;
}

function poolAnchor(state, camp) {
  return findSpot(state, (e) => e > 0.26 && e < 0.33, camp.x - 260, camp.y + 40)
    ?? { x: camp.x - 260, y: camp.y + 40 };
}

function buildCamp(state, camp) {
  addBuilding(state, 'stiltHut', camp.x + 90, camp.y - 70);
  addBuilding(state, 'campfire', camp.x + 30, camp.y - 10);
  addBuilding(state, 'tideFence', camp.x - 60, camp.y + 40);
  addBuilding(state, 'tideFence', camp.x - 60, camp.y - 30);
}

// Scene 1 — low tide morning: the warden works the pools while a shorehound
// watches from the rocks and the stilt camp stands behind.
function sceneTidepools() {
  const state = baseState(7);
  setClock(state, 0.36, 0.02, 'clear'); // morning, low tide
  const camp = campAnchor(state);
  const pool = poolAnchor(state, camp);
  buildCamp(state, camp);
  state.player.x = pool.x;
  state.player.y = pool.y;
  state.player.angle = -2.4;
  state.player.health = 92;
  state.player.hunger = 68;
  state.player.thirst = 74;
  state.player.tools.knife = true;
  stockPack(state, { driftwood: 4, shell: 3, fish: 2, crabmeat: 1, berry: 2, fiber: 3, stone: 2 });
  state.stats.gathered = 9;
  state.flags.objectiveIdx = 1;
  placeCreature(state, 'tidecrab', pool.x - 70, pool.y + 30);
  placeCreature(state, 'tidecrab', pool.x + 55, pool.y - 45);
  placeCreature(state, 'tidecrab', pool.x + 110, pool.y + 55);
  placeCreature(state, 'shorehound', camp.x + 190, camp.y - 130, { angle: 2.6 });
  placeCreature(state, 'gull', pool.x - 130, pool.y - 90);
  const input = emptyInput();
  input.gather = true;
  input.aimX = pool.x - 60;
  input.aimY = pool.y - 40;
  step(state, 1.2, input);
  setClock(state, 0.36, 0.02, 'clear');
  state.flags.objectiveIdx = 1;
  state.floaters = [];
  state.player.gatherTimer = 0.3;
  addFloater(state, pool.x - 46, pool.y - 52, '+1 FISH', '#b9d6e2');
  addFloater(state, pool.x + 84, pool.y - 8, '+1 SHELL', '#f2c94c');
  announce(state, 'LOW WATER - THE POOLS ARE FULL OF FOOD');
  const camera = { x: pool.x - 430, y: pool.y - 240 };
  return { state, view: { camera } };
}

// Scene 2 — late afternoon at the dry camp: crafting panel open, the raft
// recipe highlighted, fire lit, pack full of the morning's work.
function sceneCampCraft() {
  const state = baseState(7);
  setClock(state, 0.55, 0.85, 'clear'); // afternoon, ebbing toward low water
  const camp = campAnchor(state);
  buildCamp(state, camp);
  state.player.x = camp.x + 10;
  state.player.y = camp.y + 26;
  state.player.angle = -0.7;
  state.player.health = 88;
  state.player.hunger = 57;
  state.player.thirst = 63;
  state.player.tools.knife = true;
  state.player.tools.spear = true;
  stockPack(state, { driftwood: 5, plank: 6, rope: 3, shell: 2, fiber: 4, stone: 3, fish: 1, cookedfish: 1, berry: 3, glowgel: 1 });
  state.stats.gathered = 21;
  state.stats.crafted = 4;
  state.stats.built = 3;
  state.flags.objectiveIdx = 3;
  state.dayCount = 2;
  state.nightsSurvived = 1;
  placeCreature(state, 'tidecrab', camp.x - 180, camp.y + 90);
  placeCreature(state, 'gull', camp.x - 90, camp.y - 120);
  state.pickups.push({ item: 'crabmeat', x: camp.x - 40, y: camp.y + 60, bob: 1 });
  step(state, 0.8);
  setClock(state, 0.55, 0.85, 'clear');
  state.flags.objectiveIdx = 3;
  state.player.x = camp.x + 10;
  state.player.y = camp.y + 26;
  addFloater(state, camp.x + 30, camp.y - 44, 'FIRE FED', '#f2c94c');
  announce(state, 'EBBING - BUILD THE RAFT BEFORE THE FLOOD');
  const camera = { x: camp.x - 560, y: camp.y - 230 };
  return { state, view: { camera, craftOpen: true, craftCursor: 9 } };
}

// Scene 3 — the same camp at high tide: hut dry on its stilts, fire drowned,
// the warden aboard the raft among jellydrifts and uncovered pearls.
function sceneFloodCamp() {
  const state = baseState(7);
  setClock(state, 0.60, 0.5, 'clear'); // late day, high tide
  const camp = campAnchor(state);
  buildCamp(state, camp);
  const fire = state.buildings.find((b) => b.type === 'campfire');
  if (fire) fire.fuel = 0; // the flood took it
  const raftSpot = findSpot(state, (e) => e > 0.34 && e < 0.46, camp.x - 170, camp.y + 30) ?? { x: camp.x - 170, y: camp.y + 30 };
  const raft = addBuilding(state, 'raft', raftSpot.x, raftSpot.y);
  state.player.x = raftSpot.x;
  state.player.y = raftSpot.y;
  state.player.onRaft = raft;
  state.player.angle = -2.9;
  state.player.health = 84;
  state.player.hunger = 61;
  state.player.thirst = 70;
  state.player.tools.knife = true;
  state.player.tools.spear = true;
  stockPack(state, { driftwood: 2, shell: 2, fish: 2, glowgel: 2, pearl: 1, berry: 2, fiber: 2, plank: 1 });
  state.stats.gathered = 34;
  state.stats.crafted = 7;
  state.stats.built = 5;
  state.flags.objectiveIdx = 4;
  state.dayCount = 3;
  state.nightsSurvived = 2;
  placeCreature(state, 'jellydrift', raftSpot.x - 120, raftSpot.y - 60);
  placeCreature(state, 'jellydrift', raftSpot.x - 60, raftSpot.y + 90);
  placeCreature(state, 'jellydrift', raftSpot.x + 90, raftSpot.y + 70);
  placeCreature(state, 'jellydrift', raftSpot.x - 200, raftSpot.y + 20);
  placeCreature(state, 'shorehound', camp.x + 230, camp.y - 150, { angle: 2.9 });
  placeCreature(state, 'gull', raftSpot.x - 40, raftSpot.y - 130);
  step(state, 0.8);
  setClock(state, 0.60, 0.5, 'clear');
  state.flags.objectiveIdx = 4;
  state.player.onRaft = raft;
  state.player.x = raft.x;
  state.player.y = raft.y;
  addFloater(state, raftSpot.x - 90, raftSpot.y - 40, 'PEARL!', '#f5eeda');
  addFloater(state, camp.x + 90, camp.y - 132, 'HUT STAYS DRY', '#f2c94c');
  announce(state, 'HIGH TIDE - THE FLOOD FEEDS WHO RIDES IT');
  const camera = { x: camp.x - 620, y: camp.y - 240 };
  return { state, view: { camera } };
}

// Scene 4 — storm night: lantern lit, beacon burning on the high ground,
// and the Old One Below lunging out of the dark water.
function sceneNightStorm() {
  const state = baseState(7);
  setClock(state, 0.88, 0.5, 'storm'); // deep night, storm flood
  const camp = campAnchor(state);
  buildCamp(state, camp);
  const beaconSpot = findSpot(state, (e) => e > 0.70, camp.x + 340, camp.y + 30) ?? { x: camp.x + 340, y: camp.y + 30 };
  addBuilding(state, 'beacon', beaconSpot.x, beaconSpot.y);
  state.flags.beaconLit = true;
  state.flags.beaconTimer = 40;
  const raftSpot = findSpot(state, (e) => e > 0.30 && e < 0.42, camp.x - 220, camp.y + 10) ?? { x: camp.x - 220, y: camp.y + 10 };
  const raft = addBuilding(state, 'raft', raftSpot.x, raftSpot.y);
  state.player.x = raftSpot.x;
  state.player.y = raftSpot.y;
  state.player.onRaft = raft;
  state.player.angle = Math.PI; // spear toward the deep
  state.player.health = 63;
  state.player.hunger = 44;
  state.player.thirst = 58;
  state.player.tools.knife = true;
  state.player.tools.spear = true;
  state.player.tools.lantern = true;
  state.player.swingTimer = 0.14;
  stockPack(state, { driftwood: 1, glowgel: 3, cookedfish: 1, pearl: 2, shell: 1, fiber: 2 });
  state.stats.gathered = 52;
  state.stats.crafted = 11;
  state.stats.built = 6;
  state.stats.kills = 9;
  state.flags.objectiveIdx = 6;
  state.dayCount = 4;
  state.nightsSurvived = 3;
  const lev = placeCreature(state, 'leviathan', raftSpot.x - 165, raftSpot.y + 16, { state: 'lunge', timer: 1.2, angle: 0.02, hp: 188 });
  lev.maxHp = 260;
  placeCreature(state, 'jellydrift', raftSpot.x - 70, raftSpot.y + 100);
  placeCreature(state, 'jellydrift', raftSpot.x + 60, raftSpot.y - 90);
  step(state, 0.5);
  setClock(state, 0.88, 0.5, 'storm');
  state.flags.objectiveIdx = 6;
  state.lightning = 0.55;
  state.player.onRaft = raft;
  state.player.x = raft.x;
  state.player.y = raft.y;
  state.player.swingTimer = 0.14;
  // Re-pose the leviathan after the step so its head threatens the raft.
  lev.x = raft.x - 205;
  lev.y = raft.y + 20;
  lev.angle = 0.02;
  addFloater(state, raft.x - 250, raft.y - 62, 'THE OLD ONE BELOW', '#a8ecff');
  addFloater(state, state.player.x + 30, state.player.y - 46, '-18 HP', '#e2483d');
  announce(state, 'STORM NIGHT - HOLD THE BEACON UNTIL DAWN');
  const camera = { x: raft.x - 400, y: raft.y - 235 };
  return { state, view: { camera } };
}

export const SCENES = [
  { name: '1-tidepools', title: 'Low tide gathering', build: sceneTidepools },
  { name: '2-campcraft', title: 'Dry camp and crafting', build: sceneCampCraft },
  { name: '3-floodcamp', title: 'The camp at high tide', build: sceneFloodCamp },
  { name: '4-nightstorm', title: 'Storm night and the Old One', build: sceneNightStorm },
];

export function buildScene(name) {
  const scene = SCENES.find((s) => s.name === name) ?? SCENES[0];
  return scene.build();
}
