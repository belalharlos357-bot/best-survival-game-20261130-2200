// World generation and the clocks that rule it: tide, day, weather.
// The coast is one seeded heightmap; everything else — where pools form,
// what drowns at high tide, where the beacon must stand — follows from it.

import { WORLD, TIDE, DAY, SPAWN, SURVIVAL } from './config.js';
import { mulberry32, fbm, clamp, hash2 } from './rng.js';
import { BUILDINGS } from './data.js';

export function tideLevelAt(tidePhase, storm = false) {
  // Smooth flood/ebb: sine eased so the turn of the tide lingers.
  const s = Math.sin(tidePhase * Math.PI * 2 - Math.PI / 2) * 0.5 + 0.5;
  const eased = s * s * (3 - 2 * s);
  let level = TIDE.low + (TIDE.high - TIDE.low) * eased;
  if (storm) level += TIDE.stormBoost * eased;
  return level;
}

export function tideLabel(state) {
  const rising = state.tideTrend > 0.0004;
  const falling = state.tideTrend < -0.0004;
  if (state.tideLevel > TIDE.high - 0.03) return 'HIGH TIDE';
  if (state.tideLevel < TIDE.low + 0.03) return 'LOW TIDE';
  if (rising) return 'FLOODING';
  if (falling) return 'EBBING';
  return 'SLACK WATER';
}

export function darknessAt(dayPhase) {
  // 0 at midday, 1 deep night; smooth shoulders at dawn and dusk.
  if (dayPhase < DAY.dawnAt) return 1;
  if (dayPhase < DAY.dayAt) return 1 - (dayPhase - DAY.dawnAt) / (DAY.dayAt - DAY.dawnAt);
  if (dayPhase < DAY.duskAt) return 0;
  if (dayPhase < DAY.nightAt) return (dayPhase - DAY.duskAt) / (DAY.nightAt - DAY.duskAt);
  return 1;
}

export function dayLabel(dayPhase) {
  if (dayPhase < DAY.dawnAt) return 'NIGHT';
  if (dayPhase < DAY.dayAt) return 'DAWN';
  if (dayPhase < DAY.duskAt) return 'DAY';
  if (dayPhase < DAY.nightAt) return 'DUSK';
  return 'NIGHT';
}

export function createWorld(seed = 7) {
  const rng = mulberry32(seed * 7919 + 13);
  const cols = WORLD.cols;
  const rows = WORLD.rows;
  const elevation = new Float32Array(cols * rows);
  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      const x = gx * WORLD.tile;
      const y = gy * WORLD.tile;
      // Coast runs diagonally: open sea west and south-west, high ground north-east.
      const coastT = (x * 0.78 + (WORLD.height - y) * 0.30) / WORLD.width;
      const n = fbm(x / 340, y / 340, seed * 31 + 5, 4);
      const detail = fbm(x / 90, y / 90, seed * 57 + 9, 3);
      let e = 0.02 + coastT * 1.12 + (n - 0.5) * 0.34 + (detail - 0.5) * 0.07;
      // A sheltered bay bites into the flats near the middle of the coast.
      const bayD = Math.hypot(x - WORLD.width * 0.42, y - WORLD.height * 0.52);
      e -= 0.10 * Math.exp(-(bayD * bayD) / (2 * 260 * 260));
      elevation[gy * cols + gx] = clamp(e, 0.01, 0.99);
    }
  }

  const state = {
    seed,
    time: 0,
    dayPhase: DAY.startPhase,
    dayCount: 1,
    nightsSurvived: 0,
    wasNight: false,
    tidePhase: 0.08,
    tideLevel: tideLevelAt(0.08),
    tideTrend: 0,
    weather: 'clear',
    weatherTimer: 90,
    lightning: 0,
    elevation,
    cols,
    rows,
    player: null,
    creatures: [],
    nodes: [],
    buildings: [],
    pickups: [],
    particles: [],
    floaters: [],
    stats: { gathered: 0, crafted: 0, kills: 0, built: 0 },
    flags: { beaconLit: false, beaconTimer: 0, won: false, dead: false, objectiveIdx: 0 },
    message: '',
    messageTimer: 0,
    rng: mulberry32(seed * 104729 + 3),
  };

  placeNodes(state, rng);
  return state;
}

export function elevationAt(state, x, y) {
  const gx = clamp(Math.floor(x / WORLD.tile), 0, state.cols - 1);
  const gy = clamp(Math.floor(y / WORLD.tile), 0, state.rows - 1);
  return state.elevation[gy * state.cols + gx];
}

export function waterDepthAt(state, x, y) {
  return state.tideLevel - elevationAt(state, x, y);
}

export function isSeaWater(state, x, y) {
  return waterDepthAt(state, x, y) > 0.005;
}

export function isPoolWater(state, x, y) {
  const e = elevationAt(state, x, y);
  return e < TIDE.poolLevel && e >= state.tideLevel - 0.005;
}

export function isDeepWater(state, x, y) {
  return waterDepthAt(state, x, y) > 0.20;
}

export function isWalkableLand(state, x, y) {
  return elevationAt(state, x, y) >= state.tideLevel - 0.02;
}

function scatter(state, rng, count, accept) {
  const out = [];
  let guard = 0;
  while (out.length < count && guard++ < count * 60) {
    const x = 40 + rng() * (WORLD.width - 80);
    const y = 40 + rng() * (WORLD.height - 80);
    const e = elevationAt(state, x, y);
    if (accept(e, x, y)) out.push({ x, y, e });
  }
  return out;
}

function placeNodes(state, rng) {
  const add = (type, spots, amount, yieldItem) => {
    for (const s of spots) {
      state.nodes.push({
        type, x: s.x, y: s.y, amount, maxAmount: amount,
        yieldItem, respawn: 0, wobble: rng() * Math.PI * 2,
      });
    }
  };
  add('driftwood', scatter(state, rng, SPAWN.driftwood, (e) => e > 0.30 && e < 0.60), 2, 'driftwood');
  add('shellbed', scatter(state, rng, SPAWN.shells, (e) => e > 0.28 && e < 0.48), 2, 'shell');
  add('stone', scatter(state, rng, SPAWN.stones, (e) => e > 0.42), 3, 'stone');
  add('kelp', scatter(state, rng, SPAWN.kelpBeds, (e) => e < 0.34), 2, 'kelp');
  add('bush', scatter(state, rng, SPAWN.berryBushes, (e) => e > 0.58), 3, 'berry');
  add('grass', scatter(state, rng, SPAWN.grassTufts, (e) => e > 0.52 && e < 0.80), 2, 'fiber');
  add('pine', scatter(state, rng, SPAWN.brinePines, (e) => e > 0.60), 3, 'driftwood');
  add('pearlspot', scatter(state, rng, SPAWN.pearls, (e) => e > 0.18 && e < 0.36), 1, 'pearl');
}

export function findSpawn(state) {
  // Start on the beach above the flats, facing the pools.
  let best = { x: WORLD.width * 0.5, y: WORLD.height * 0.5 };
  let bestScore = Infinity;
  for (let y = 120; y < WORLD.height - 120; y += 24) {
    for (let x = 120; x < WORLD.width - 120; x += 24) {
      const e = elevationAt(state, x, y);
      if (e < 0.50 || e > 0.58) continue;
      const score = Math.hypot(x - WORLD.width * 0.46, y - WORLD.height * 0.5);
      if (score < bestScore) { bestScore = score; best = { x, y }; }
    }
  }
  return best;
}

export function updateClocks(state, dt) {
  state.time += dt;
  const prevLevel = state.tideLevel;
  state.tidePhase = (state.tidePhase + dt / TIDE.period) % 1;
  state.tideLevel = tideLevelAt(state.tidePhase, state.weather === 'storm');
  state.tideTrend = (state.tideLevel - prevLevel) / Math.max(dt, 0.0001);

  const prevPhase = state.dayPhase;
  state.dayPhase = (state.dayPhase + dt / DAY.length) % 1;
  const night = darknessAt(state.dayPhase) > 0.75;
  if (state.wasNight && !night && state.dayPhase > DAY.dawnAt && state.dayPhase < 0.5) {
    state.nightsSurvived += 1;
    state.dayCount += 1;
    announce(state, `DAWN OF DAY ${state.dayCount} - YOU SURVIVED THE NIGHT`);
    rollWeather(state, true);
  }
  if (!state.wasNight && night) rollWeather(state, false);
  state.wasNight = night;
  if (state.dayPhase < prevPhase && !night) state.dayCount += 0; // wrap handled by dawn branch

  // Weather drifts; storms love the later nights.
  state.weatherTimer -= dt;
  if (state.weatherTimer <= 0) rollWeather(state, darknessAt(state.dayPhase) < 0.5);
  if (state.weather === 'storm') {
    state.lightning = Math.max(0, state.lightning - dt * 3);
    if (state.rng() < dt * 0.25) state.lightning = 1;
  } else {
    state.lightning = 0;
  }

  if (state.messageTimer > 0) state.messageTimer -= dt;
}

function rollWeather(state, morning) {
  const r = state.rng();
  const stormChance = 0.10 + state.nightsSurvived * 0.05 + (state.flags.beaconLit ? 0.25 : 0);
  if (r < stormChance) state.weather = 'storm';
  else if (r < stormChance + 0.28) state.weather = 'rain';
  else state.weather = 'clear';
  state.weatherTimer = 70 + state.rng() * 90;
  if (state.weather === 'storm') announce(state, 'A STORM IS COMING IN WITH THE TIDE');
  else if (state.weather === 'rain') announce(state, 'RAIN - PRESS F TO DRINK');
  else if (morning) announce(state, 'CLEAR SKIES OVER THE FLATS');
}

export function announce(state, text) {
  state.message = text;
  state.messageTimer = 4.5;
}

export function updateNodesAndBuildings(state, dt) {
  for (const node of state.nodes) {
    if (node.amount <= 0) {
      node.respawn -= dt;
      if (node.respawn <= 0) node.amount = node.maxAmount;
    }
  }
  const flooded = (b) => elevationAt(state, b.x, b.y) < state.tideLevel;
  for (let i = state.buildings.length - 1; i >= 0; i--) {
    const b = state.buildings[i];
    const def = BUILDINGS[b.type];
    if (b.type === 'campfire') {
      const burnRate = state.weather === 'rain' || state.weather === 'storm' ? 1.8 : 1;
      b.fuel = Math.max(0, (b.fuel ?? SURVIVAL.campfireBurnSeconds) - dt * burnRate);
      if (flooded(b)) b.fuel = 0;
      if (b.fuel > 0 && state.rng() < dt * 6) spawnParticle(state, b.x, b.y - 8, 'ember');
    }
    if (!def.floodProof && flooded(b)) {
      b.hp -= dt * 4;
      if (b.hp <= 0) {
        announce(state, `THE FLOOD TOOK YOUR ${def.name.toUpperCase()}`);
        state.buildings.splice(i, 1);
        continue;
      }
    }
    if (state.weather === 'storm' && !def.floodProof) b.hp -= dt * 0.6;
  }
  // Beacon: once lit it must burn through the night; storm waves test it.
  if (state.flags.beaconLit && !state.flags.won) {
    state.flags.beaconTimer += dt;
    if (state.flags.beaconTimer >= SURVIVAL.beaconBurnSeconds && darknessAt(state.dayPhase) < 0.4) {
      state.flags.won = true;
      announce(state, 'A SAIL ON THE HORIZON - RESCUE AT DAWN');
    }
  }
  if (!state.flags.won && state.nightsSurvived >= SURVIVAL.nightsToWin) {
    state.flags.won = true;
    announce(state, 'FIVE NIGHTS HELD - THE RESCUE BOAT FOUND YOUR FIRES');
  }
}

export function spawnParticle(state, x, y, kind) {
  const rng = state.rng;
  state.particles.push({
    x, y, kind,
    vx: (rng() - 0.5) * 24, vy: -18 - rng() * 26,
    life: 0.7 + rng() * 0.7, maxLife: 1.4,
  });
  if (state.particles.length > 240) state.particles.splice(0, state.particles.length - 240);
}

export function addFloater(state, x, y, text, color = '#f3e9cf') {
  state.floaters.push({ x, y, text, color, life: 1.6 });
  if (state.floaters.length > 24) state.floaters.shift();
}

export function updateParticles(state, dt) {
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) state.particles.splice(i, 1);
  }
  for (let i = state.floaters.length - 1; i >= 0; i--) {
    const f = state.floaters[i];
    f.y -= dt * 22;
    f.life -= dt;
    if (f.life <= 0) state.floaters.splice(i, 1);
  }
}

export function tileHash(state, gx, gy) {
  return hash2(gx, gy, state.seed * 131 + 7);
}
