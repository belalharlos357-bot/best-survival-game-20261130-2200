// Inventory and crafting: what the forager carries, what can be made from it,
// and the buildables that answer the night (fire, light, walls, shelter).

import { ITEMS } from './config.js';

/** Recipe kinds: 'tool' goes to the pack, 'build' enters placement mode, 'cook' needs a lit fire nearby. */
export const RECIPES = [
  { id: 'axe',      name: 'Shard Axe',    kind: 'tool',  cost: { wood: 2, shard: 2 },
    blurb: 'Gather twice as fast.' },
  { id: 'spear',    name: 'Thorn Spear',  kind: 'tool',  cost: { wood: 2, shard: 1, fiber: 2 },
    blurb: 'Hits hard, knocks beasts back.' },
  { id: 'campfire', name: 'Campfire',     kind: 'build', cost: { wood: 4, shard: 2 },
    blurb: 'Light, warmth, safety. Burns timber.' },
  { id: 'lantern',  name: 'Glow Lantern', kind: 'build', cost: { glow: 2, fiber: 1, wood: 1 },
    blurb: 'A small light that never dies.' },
  { id: 'wall',     name: 'Bramble Wall', kind: 'build', cost: { wood: 3, fiber: 2 },
    blurb: 'Thornbacks cannot pass. For a while.' },
  { id: 'leanto',   name: 'Lean-to',      kind: 'build', cost: { wood: 6, fiber: 3 },
    blurb: 'Rest by it to mend faster.' },
  { id: 'meal',     name: 'Roast Meal',   kind: 'cook',  cost: { meat: 1, cap: 1 },
    blurb: 'Cook at a campfire. Very filling.' },
];

export function recipeById(id) {
  return RECIPES.find((r) => r.id === id) || null;
}

/** A fresh, empty pack. */
export function makeInventory() {
  const inv = {};
  for (const id of Object.keys(ITEMS)) inv[id] = 0;
  return inv;
}

export function addItem(inv, id, n = 1) {
  inv[id] = (inv[id] || 0) + n;
}

export function countItem(inv, id) {
  return inv[id] || 0;
}

export function hasItems(inv, cost) {
  for (const [id, n] of Object.entries(cost)) {
    if (countItem(inv, id) < n) return false;
  }
  return true;
}

export function spendItems(inv, cost) {
  for (const [id, n] of Object.entries(cost)) inv[id] -= n;
}

/** "2 Timber · 1 Shard" for a recipe's cost, for the craft panel. */
const SHORT_NAMES = { wood: 'Timber', shard: 'Shard', cap: 'Cap', glow: 'Glow', fiber: 'Fiber', meat: 'Meat', meal: 'Meal', axe: 'Axe', spear: 'Spear' };
export function costText(recipe) {
  return Object.entries(recipe.cost)
    .map(([id, n]) => `${n} ${SHORT_NAMES[id] || ITEMS[id].name}`)
    .join(' · ');
}

/**
 * Why a recipe cannot be crafted right now, or '' when it can.
 * `nearFire` is whether a lit campfire is in reach (cooking needs one).
 */
export function craftBlocker(inv, recipe, nearFire) {
  if (recipe.kind === 'tool' && countItem(inv, recipe.id) > 0) return 'Already carried';
  if (recipe.kind === 'cook' && !nearFire) return 'Needs a campfire';
  if (!hasItems(inv, recipe.cost)) return 'Missing materials';
  return '';
}

/** Craft a tool or a meal. Buildables are placed by the world instead (see world.placeStructure). */
export function craftItem(inv, recipe) {
  spendItems(inv, recipe.cost);
  addItem(inv, recipe.id, 1);
}

/** The best edible in the pack right now, preferring cooked food, or null. */
export function bestFood(inv) {
  if (countItem(inv, 'meal') > 0) return 'meal';
  if (countItem(inv, 'cap') > 0) return 'cap';
  if (countItem(inv, 'meat') > 0) return 'meat';
  return null;
}
