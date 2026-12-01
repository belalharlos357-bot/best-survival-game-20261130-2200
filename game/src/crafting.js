// Inventory, crafting and building. The craft panel, the number keys and
// the screenshot scenes all call these same functions.

import { RECIPES, ITEMS, BUILDINGS, OBJECTIVES } from './data.js';
import { elevationAt, announce, addFloater } from './world.js';
import { SURVIVAL } from './config.js';

export function createInventory() {
  return { driftwood: 0, stone: 0, shell: 0, fiber: 0, kelp: 0, crabmeat: 0, fish: 0, berry: 0, pearl: 0, glowgel: 0, plank: 0, rope: 0, cookedfish: 0, roastcrab: 0, leviathanPearl: 0 };
}

export function giveItem(state, item, count = 1) {
  state.player.inventory[item] = (state.player.inventory[item] ?? 0) + count;
}

export function canAfford(state, recipe) {
  for (const [item, n] of Object.entries(recipe.cost)) {
    if ((state.player.inventory[item] ?? 0) < n) return false;
  }
  return true;
}

export function missingText(state, recipe) {
  const parts = [];
  for (const [item, n] of Object.entries(recipe.cost)) {
    const have = state.player.inventory[item] ?? 0;
    if (have < n) parts.push(`${ITEMS[item]?.name ?? item} ${have}/${n}`);
  }
  return parts.join('  ');
}

export function nearCampfire(state) {
  const p = state.player;
  return state.buildings.some(
    (b) => b.type === 'campfire' && (b.fuel ?? 0) > 0 && Math.hypot(b.x - p.x, b.y - p.y) < 90,
  );
}

export function recipeState(state, recipe) {
  if (recipe.kind === 'tool' && state.player.tools[recipe.id]) return 'owned';
  if (recipe.needsFire && !nearCampfire(state)) return 'needsfire';
  if (!canAfford(state, recipe)) return 'poor';
  return 'ready';
}

// Craft an item/tool immediately, or return a building recipe to place.
export function craft(state, recipeId) {
  const recipe = RECIPES.find((r) => r.id === recipeId);
  if (!recipe) return null;
  const st = recipeState(state, recipe);
  if (st === 'owned') { announce(state, 'YOU ALREADY CARRY THAT'); return null; }
  if (st === 'needsfire') { announce(state, 'COOKING NEEDS A LIT CAMPFIRE'); return null; }
  if (st === 'poor') { announce(state, `NEED ${missingText(state, recipe).toUpperCase()}`); return null; }
  if (recipe.kind === 'build') return recipe; // placement happens on click
  payCost(state, recipe);
  if (recipe.kind === 'tool') {
    state.player.tools[recipe.id] = true;
    announce(state, `CRAFTED: ${recipe.name.toUpperCase()}`);
  } else {
    giveItem(state, recipe.makes, recipe.count ?? 1);
    announce(state, `MADE ${recipe.name.toUpperCase()}`);
  }
  state.stats.crafted += 1;
  checkObjectives(state);
  return null;
}

function payCost(state, recipe) {
  for (const [item, n] of Object.entries(recipe.cost)) {
    state.player.inventory[item] -= n;
  }
}

export function placementProblem(state, recipe, x, y) {
  const p = state.player;
  if (Math.hypot(x - p.x, y - p.y) > 120) return 'TOO FAR - BUILD BESIDE YOU';
  const e = elevationAt(state, x, y);
  if (recipe.id === 'raft') {
    if (e > state.tideLevel + 0.06) return 'A RAFT NEEDS WATER OR WET SAND';
  } else if (recipe.id === 'beacon') {
    if (e < 0.66) return 'THE BEACON NEEDS HIGH GROUND';
  } else if (recipe.id === 'campfire') {
    if (e < state.tideLevel) return 'FIRE WILL NOT LIGHT UNDER WATER';
  } else if (e < state.tideLevel - 0.04 && recipe.id !== 'stiltHut') {
    return 'TOO DEEP TO BUILD THERE';
  }
  for (const b of state.buildings) {
    if (Math.hypot(b.x - x, b.y - y) < BUILDINGS[b.type].radius + 18) return 'SOMETHING STANDS THERE';
  }
  return null;
}

export function placeBuilding(state, recipe, x, y) {
  const problem = placementProblem(state, recipe, x, y);
  if (problem) { announce(state, problem); return false; }
  if (!canAfford(state, recipe)) { announce(state, 'NOT ENOUGH MATERIALS'); return false; }
  payCost(state, recipe);
  const building = {
    type: recipe.id, x, y,
    hp: BUILDINGS[recipe.id].hp,
    fuel: recipe.id === 'campfire' ? SURVIVAL.campfireBurnSeconds : undefined,
  };
  state.buildings.push(building);
  state.stats.built += 1;
  state.stats.crafted += 1;
  announce(state, `BUILT: ${recipe.name.toUpperCase()}`);
  if (recipe.id === 'beacon') {
    state.flags.beaconLit = true;
    state.flags.beaconTimer = 0;
    addFloater(state, x, y - 60, 'THE BEACON BURNS!', '#f2c94c');
  }
  checkObjectives(state);
  return true;
}

export function eatBestFood(state) {
  const p = state.player;
  const foods = Object.entries(p.inventory)
    .filter(([id, n]) => n > 0 && ITEMS[id]?.kind === 'food')
    .sort((a, b) => (ITEMS[b[0]].hunger ?? 0) - (ITEMS[a[0]].hunger ?? 0));
  if (foods.length === 0) { announce(state, 'NOTHING TO EAT - GATHER OR HUNT'); return false; }
  const [id] = foods[0];
  p.inventory[id] -= 1;
  p.hunger = Math.min(100, p.hunger + (ITEMS[id].hunger ?? 0));
  p.thirst = Math.min(100, p.thirst + (ITEMS[id].thirst ?? 0));
  addFloater(state, p.x, p.y - 34, `+${ITEMS[id].hunger} FOOD`, '#e8933c');
  return true;
}

export function checkObjectives(state) {
  const f = state.flags;
  const p = state.player;
  const advance = (to) => {
    if (f.objectiveIdx < to) {
      f.objectiveIdx = to;
      announce(state, `OBJECTIVE: ${OBJECTIVES[to].toUpperCase()}`);
    }
  };
  if (state.stats.gathered >= 4) advance(1);
  if (p.tools.spear) advance(2);
  if (state.buildings.some((b) => b.type === 'stiltHut')) advance(3);
  if ((p.inventory.glowgel ?? 0) >= 2 || p.tools.lantern) advance(4);
  if ((p.inventory.leviathanPearl ?? 0) >= 1) advance(5);
  if (f.beaconLit) advance(6);
}

export function currentObjective(state) {
  return OBJECTIVES[Math.min(state.flags.objectiveIdx, OBJECTIVES.length - 1)];
}
