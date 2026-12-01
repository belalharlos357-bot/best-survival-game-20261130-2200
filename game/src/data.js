// TIDEWARDEN content tables: items, recipes, buildings, creatures, biomes.
// The simulation and the HUD both read from here, so a cost shown in the
// crafting panel is always the cost the world charges.

export const ITEMS = {
  driftwood: { name: 'Driftwood', kind: 'material', color: '#b08954', blurb: 'Salt-bleached timber the sea gives back.' },
  stone: { name: 'Stone', kind: 'material', color: '#9a968e', blurb: 'Wave-rounded, heavy in the hand.' },
  shell: { name: 'Shell', kind: 'material', color: '#f2d7c9', blurb: 'Sharp edge, bright enough to signal with.' },
  fiber: { name: 'Grass Fiber', kind: 'material', color: '#7fae56', blurb: 'Dune grass, twisted into cord.' },
  kelp: { name: 'Kelp', kind: 'food', color: '#3e7d4e', hunger: 8, thirst: 4, blurb: 'Chewy, salty, better than nothing.' },
  crabmeat: { name: 'Crab Meat', kind: 'food', color: '#e88a6a', hunger: 16, thirst: 3, blurb: 'Sweet meat from the tide flats.' },
  fish: { name: 'Silverfish', kind: 'food', color: '#b9d6e2', hunger: 14, thirst: 2, blurb: 'Caught by hand in the pools.' },
  berry: { name: 'Brineberry', kind: 'food', color: '#7a4a8c', hunger: 9, thirst: 7, blurb: 'Tart berries from the high grass.' },
  pearl: { name: 'Tide Pearl', kind: 'treasure', color: '#f5eeda', blurb: 'Only the flood uncovers these.' },
  glowgel: { name: 'Glowgel', kind: 'material', color: '#7fe8d8', blurb: 'Jellydrift light, bottled in its own skin.' },
  plank: { name: 'Plank', kind: 'material', color: '#c49a63', blurb: 'Driftwood split and squared.' },
  rope: { name: 'Rope', kind: 'material', color: '#cbb98a', blurb: 'Three strands of dune grass.' },
  cookedfish: { name: 'Roast Fish', kind: 'food', color: '#d9a05b', hunger: 30, thirst: 2, blurb: 'Crisp skin, smoky flesh.' },
  roastcrab: { name: 'Roast Crab', kind: 'food', color: '#c95f3d', hunger: 34, blurb: 'Worth every pinched finger.' },
  leviathanPearl: { name: 'Leviathan Pearl', kind: 'treasure', color: '#a8ecff', blurb: 'The old one under the flood carries it.' },
};

export const TOOLS = {
  knife: { name: 'Shell Knife', damage: 11, gatherBonus: 0.5, blurb: 'Cuts fiber, pries shells, argues with crabs.' },
  spear: { name: 'Tide Spear', damage: 19, reach: 74, blurb: 'Long enough to keep the hounds honest.' },
  lantern: { name: 'Glow Lantern', light: 150, blurb: 'Jelly light that never drowns.' },
};

export const RECIPES = [
  { id: 'knife', name: 'Shell Knife', kind: 'tool', cost: { shell: 2, driftwood: 1 }, blurb: 'Faster gathering, sharper arguments.' },
  { id: 'spear', name: 'Tide Spear', kind: 'tool', cost: { driftwood: 2, shell: 1, fiber: 2 }, blurb: 'Reach for hounds and the thing below.' },
  { id: 'lantern', name: 'Glow Lantern', kind: 'tool', cost: { glowgel: 2, shell: 1, fiber: 1 }, blurb: 'Light the flood cannot put out.' },
  { id: 'plank', name: 'Plank x2', kind: 'item', makes: 'plank', count: 2, cost: { driftwood: 1 }, blurb: 'Split timber for building.' },
  { id: 'rope', name: 'Rope', kind: 'item', makes: 'rope', count: 1, cost: { fiber: 3 }, blurb: 'Cord for rafts and stilts.' },
  { id: 'cookedfish', name: 'Roast Fish', kind: 'cook', makes: 'cookedfish', count: 1, cost: { fish: 1 }, needsFire: true, blurb: 'Cook at a campfire.' },
  { id: 'roastcrab', name: 'Roast Crab', kind: 'cook', makes: 'roastcrab', count: 1, cost: { crabmeat: 1 }, needsFire: true, blurb: 'Cook at a campfire.' },
  { id: 'campfire', name: 'Campfire', kind: 'build', cost: { stone: 3, driftwood: 2 }, blurb: 'Cook, warm up, keep the dark back.' },
  { id: 'stiltHut', name: 'Stilt Hut', kind: 'build', cost: { plank: 6, rope: 2, driftwood: 2 }, blurb: 'A floor the flood cannot reach. Rest to heal.' },
  { id: 'raft', name: 'Raft', kind: 'build', cost: { plank: 5, rope: 3 }, blurb: 'Ride the flood instead of fighting it.' },
  { id: 'tideFence', name: 'Tide Fence', kind: 'build', cost: { driftwood: 3, fiber: 2 }, blurb: 'Slows hounds; the sea flows through.' },
  { id: 'beacon', name: 'Signal Beacon', kind: 'build', cost: { stone: 6, plank: 4, glowgel: 3, leviathanPearl: 1 }, blurb: 'Light it on high ground. Survive its night.' },
];

export const BUILDINGS = {
  campfire: { name: 'Campfire', radius: 20, solid: true, light: 170, floodProof: false, hp: 60 },
  stiltHut: { name: 'Stilt Hut', radius: 34, solid: true, light: 0, floodProof: true, hp: 220 },
  raft: { name: 'Raft', radius: 30, solid: false, light: 0, floodProof: true, hp: 160, vehicle: true },
  tideFence: { name: 'Tide Fence', radius: 18, solid: true, light: 0, floodProof: true, hp: 90 },
  beacon: { name: 'Signal Beacon', radius: 26, solid: true, light: 260, floodProof: true, hp: 300 },
};

export const CREATURES = {
  tidecrab: {
    name: 'Tidecrab', hp: 14, speed: 74, radius: 11, hostile: false,
    drops: { crabmeat: 1 }, habitat: 'flats',
    blurb: 'Sidesteps through the pools; flees anything tall.',
  },
  shorehound: {
    name: 'Shorehound', hp: 46, speed: 138, radius: 15, hostile: true,
    drops: { crabmeat: 2 }, habitat: 'land',
    blurb: 'Hunts the dry sand at dusk. Cannot swim; the flood saves you.',
  },
  jellydrift: {
    name: 'Jellydrift', hp: 18, speed: 34, radius: 13, hostile: true,
    drops: { glowgel: 1 }, habitat: 'water',
    blurb: 'Drifts in with the flood. Beautiful, and it stings.',
  },
  leviathan: {
    name: 'The Old One Below', hp: 260, speed: 96, radius: 46, hostile: true,
    drops: { leviathanPearl: 1 }, habitat: 'deep',
    blurb: 'A shadow longer than the raft, circling on storm nights.',
  },
  gull: {
    name: 'Gull', hp: 6, speed: 120, radius: 9, hostile: false,
    drops: {}, habitat: 'air',
    blurb: 'Where gulls gather, fish are close.',
  },
};

export const BIOMES = [
  { id: 'deep', name: 'Open Sea', maxElev: 0.16, color: '#14506e' },
  { id: 'shallows', name: 'Shallows', maxElev: 0.30, color: '#2b7f9e' },
  { id: 'flats', name: 'Tide Flats', maxElev: 0.44, color: '#d9bc7e' },
  { id: 'beach', name: 'Beach', maxElev: 0.58, color: '#e8d29c' },
  { id: 'meadow', name: 'Dune Meadow', maxElev: 0.74, color: '#7cb45e' },
  { id: 'high', name: 'High Ground', maxElev: 1.01, color: '#8d8a84' },
];

export const OBJECTIVES = [
  'Gather driftwood, shells and food before the first flood.',
  'Craft a shell knife, then a tide spear.',
  'Build a stilt hut above the flood line.',
  'Ride the flood: harvest glowgel from jellydrifts.',
  'Face the Old One Below on a storm night. Take its pearl.',
  'Raise the signal beacon on high ground and light it.',
  'Hold the beacon through the night. Rescue comes at dawn.',
];

export function biomeAt(elevation) {
  for (const b of BIOMES) if (elevation < b.maxElev) return b;
  return BIOMES[BIOMES.length - 1];
}

export function itemName(id) {
  if (ITEMS[id]) return ITEMS[id].name;
  if (TOOLS[id]) return TOOLS[id].name;
  if (BUILDINGS[id]) return BUILDINGS[id].name;
  return id;
}
