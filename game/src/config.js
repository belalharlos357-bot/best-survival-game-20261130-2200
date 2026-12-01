// TIDEWARDEN — tunables for the tide-flood survival simulation.
// One place for every number the world, creatures and HUD agree on.

export const VIEW = { width: 1280, height: 480 };

export const WORLD = {
  width: 2560,
  height: 1536,
  tile: 32,
  cols: 80,
  rows: 48,
};

// Elevation is measured in tide units. The sea surface sits at tideLevel(t);
// any ground below it is under water. LOW_TIDE..HIGH_TIDE is the dry-to-drowned swing.
export const TIDE = {
  period: 180, // seconds for one full flood-and-ebb cycle
  low: 0.30,
  high: 0.62,
  poolLevel: 0.34, // tide pools hold water below this elevation even at low tide
  stormBoost: 0.07, // storms push the flood higher
};

export const DAY = {
  length: 300, // seconds per full day/night cycle
  dawnAt: 0.22,
  dayAt: 0.30,
  duskAt: 0.68,
  nightAt: 0.76,
  startPhase: 0.34, // begin mid-morning of day 1
};

export const PLAYER = {
  radius: 13,
  walkSpeed: 168,
  sprintSpeed: 252,
  swimSpeed: 92,
  raftSpeed: 210,
  maxHealth: 100,
  maxHunger: 100,
  maxThirst: 100,
  hungerRate: 0.44, // per second while walking
  sprintHungerRate: 0.95,
  thirstRate: 0.30,
  starveDamage: 1.6, // health per second at zero hunger or thirst
  regenRate: 1.1, // health per second when fed and watered
  gatherRange: 46,
  gatherTime: 0.55,
  attackRange: 58,
  attackArc: 1.9, // radians
  attackCooldown: 0.38,
  handDamage: 6,
  knockback: 150,
  hurtCooldown: 0.75,
};

export const SURVIVAL = {
  nightsToWin: 5,
  beaconBurnSeconds: 150, // light the beacon and hold it through one storm night
  campfireBurnSeconds: 240,
  campfireFuelPerWood: 45,
  hutRestRegen: 2.4,
  jellyStingDamage: 7,
  jellyStingSlow: 2.2,
  houndDamage: 9,
  leviathanDamage: 18,
  rainThirstRelief: 6, // per second standing in rain with mouth open (F key)
};

export const SPAWN = {
  crabs: 14,
  hounds: 5,
  jellies: 12,
  gulls: 6,
  driftwood: 26,
  shells: 30,
  stones: 22,
  kelpBeds: 16,
  berryBushes: 12,
  grassTufts: 40,
  pearls: 9,
  brinePines: 18,
};

export const COLORS = {
  deepWater: '#14506e',
  shallowWater: '#2b7f9e',
  poolWater: '#3fa3b8',
  wetSand: '#c9a86a',
  sand: '#e3c98f',
  grass: '#6fae5a',
  meadow: '#8cc46a',
  rock: '#8d8a84',
  cliff: '#6e6a63',
  ink: '#12262e',
  parchment: '#f3e9cf',
  hudPanel: 'rgba(10,32,42,0.82)',
  health: '#e2483d',
  hunger: '#e8933c',
  thirst: '#3ca7e8',
  tide: '#37c8c0',
  gold: '#f2c94c',
};
