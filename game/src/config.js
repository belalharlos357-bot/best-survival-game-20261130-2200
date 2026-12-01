// SPOREWOOD tunables: world size, day cycle, survival rates, creature stats, colours.
// Everything balance-related lives here so the sim files read as rules, not numbers.

export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 2600, height: 1800, border: 90 };
export const STEP = 1 / 60;

// One full cycle: dawn -> day -> dusk -> night. Seconds of real time.
export const CYCLE = { dawn: 18, day: 120, dusk: 22, night: 95 };
export const CYCLE_TOTAL = CYCLE.dawn + CYCLE.day + CYCLE.dusk + CYCLE.night;
export const NIGHTS_TO_WIN = 7;

export const PLAYER = {
  radius: 14,
  speed: 205,          // px/s walking
  sprintSpeed: 300,    // px/s with Shift (burns hunger faster)
  maxHealth: 100,
  maxHunger: 100,
  maxWarmth: 100,
  hungerPerSecond: 100 / 210,        // a full belly lasts ~3.5 minutes
  sprintHungerBonus: 100 / 140,
  warmthLossNight: 100 / 150,        // cold night air
  warmthLossRain: 100 / 110,
  warmthGainFire: 26,                // per second near a campfire
  warmthGainLantern: 9,
  starveDamage: 2.2,                 // health/s while hunger is empty
  coldDamage: 1.4,                   // health/s while warmth is empty
  regenPerSecond: 1.6,               // health/s when fed and warm
  gatherRange: 58,
  gatherSeconds: 0.5,                // one swing of gathering
  axeGatherSeconds: 0.3,
  attackRange: 74,
  attackArc: 1.9,                    // radians of swing arc
  attackCooldown: 0.38,
  spearDamage: 34,
  bareDamage: 12,
  hurtInvuln: 0.55,                  // seconds of grace after a hit
};

export const NODE = {
  tree:   { hp: 5, yieldItem: 'wood',   yieldPerHit: 1, finalBonus: 2, radius: 20, regrow: 150 },
  rock:   { hp: 5, yieldItem: 'shard',  yieldPerHit: 1, finalBonus: 1, radius: 18, regrow: 190 },
  bush:   { hp: 2, yieldItem: 'cap',    yieldPerHit: 1, finalBonus: 1, radius: 16, regrow: 80 },
  bramble:{ hp: 3, yieldItem: 'fiber',  yieldPerHit: 1, finalBonus: 1, radius: 17, regrow: 120 },
  glowcap:{ hp: 2, yieldItem: 'glow',   yieldPerHit: 1, finalBonus: 1, radius: 15, regrow: 100 },
};

export const ITEMS = {
  wood:  { name: 'Timber',    colour: '#b07a45' },
  shard: { name: 'Shard',     colour: '#9fd8e8' },
  cap:   { name: 'Sporecap',  colour: '#e8b4d8' },
  glow:  { name: 'Glowshard', colour: '#ffe98a' },
  fiber: { name: 'Fiber',     colour: '#a8d08d' },
  meat:  { name: 'Hare Meat', colour: '#e88a7a' },
  meal:  { name: 'Roast Meal',colour: '#f0a35e' },
  axe:   { name: 'Shard Axe', colour: '#cfe8f2' },
  spear: { name: 'Thorn Spear', colour: '#d8c9a3' },
};

export const FOOD = {
  cap:  { hunger: 26, health: 0,  label: 'Eat sporecap' },
  meat: { hunger: 34, health: 2,  label: 'Eat raw meat' },
  meal: { hunger: 68, health: 14, label: 'Eat roast meal' },
};

export const CREATURE = {
  thornback: { hp: 70, speed: 118, lungeSpeed: 265, radius: 20, damage: 13, sight: 520, meat: 2 },
  wisp:      { hp: 30, speed: 86,  radius: 12, warmthDrain: 16, sight: 640 },
  glowhare:  { hp: 18, speed: 150, fleeSpeed: 235, radius: 11, meat: 1 },
};

export const FIRE = {
  campfireRadius: 190,   // light + safety radius
  campfireFuelSeconds: 150,
  lanternRadius: 120,
  playerGlowRadius: 74,
};

export const WALL = { hp: 120, radius: 22 };

export const WEATHER = {
  rainChancePerDawn: 0.4,
  rainMinSeconds: 35,
  rainMaxSeconds: 70,
};

export const COLOURS = {
  mossDark: '#17301f',
  moss: '#1f4229',
  mossLight: '#2c5a37',
  dirt: '#4a3a28',
  pond: '#1d4a55',
  pondLight: '#2e6b7a',
  night: 'rgba(8,12,34,',
  dusk: 'rgba(84,38,66,',
  dawn: 'rgba(255,166,88,',
  hudPanel: 'rgba(16,26,20,0.82)',
  hudEdge: '#6fae7e',
  health: '#e5534b',
  hunger: '#f0a35e',
  warmth: '#6ec6e8',
  text: '#eef6e9',
  textDim: '#b9cdb2',
};
