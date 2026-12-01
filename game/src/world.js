// The Sporewood simulation: world generation, the day-night cycle, weather,
// gathering, building, combat and the survival meters. Pure rules — rendering
// and input live elsewhere; step() advances the world by one fixed tick.

import { CREATURE, CYCLE, CYCLE_TOTAL, FIRE, FOOD, ITEMS, NODE, NIGHTS_TO_WIN, PLAYER, VIEW, WALL, WEATHER, WORLD } from './config.js';
import { addItem, bestFood, countItem, craftBlocker, craftItem, makeInventory, recipeById, spendItems } from './crafting.js';
import { damageCreature, lightAt, makeCreature, updateCreatures } from './creatures.js';
import { angleDiff, chance, clamp, dist, intRange, makeRng, range } from './rng.js';

const PHASES = [
  ['dawn', CYCLE.dawn],
  ['day', CYCLE.day],
  ['dusk', CYCLE.dusk],
  ['night', CYCLE.night],
];

/** Grow a fresh Sporewood from a seed. */
export function createWorld(seed) {
  const rng = makeRng(seed);
  const world = {
    seed, rng,
    width: WORLD.width, height: WORLD.height, border: WORLD.border,
    time: 0, dt: 0,
    cycleT: 2,               // seconds into the current cycle (starts just after dawn breaks)
    phase: 'dawn', phaseT: 0,
    day: 1, nightsSurvived: 0,
    rain: 0, rainLeft: 0, rainTarget: 0,
    player: {
      x: WORLD.width / 2, y: WORLD.height / 2, vx: 0, vy: 0, radius: PLAYER.radius,
      health: PLAYER.maxHealth, hunger: 78, warmth: PLAYER.maxWarmth,
      facing: Math.PI / 2, walkPhase: 0, moving: false, sprinting: false,
      gatherT: 0, gatherTarget: null, attackCd: 0, swingT: 0, hurtT: 0, invulnT: 0,
      inventory: makeInventory(),
    },
    nodes: [], structures: [], creatures: [], drops: [], particles: [], floaters: [], toasts: [],
    events: [], stats: { gathered: 0, kills: 0, built: 0, crafted: 0 },
    camera: { x: WORLD.width / 2, y: WORLD.height / 2 },
    over: null, won: false, endless: false,
    spawnT: 0, hareT: 0,
    pond: { x: WORLD.width * 0.72, y: WORLD.height * 0.68, rx: 210, ry: 120 },
    decor: [],
  };
  world.hurtPlayer = (amount, fromX, fromY) => hurtPlayer(world, amount, fromX, fromY);
  world.spawnParticle = (x, y, kind) => spawnParticle(world, x, y, kind);
  world.spawnBurst = (x, y, kind, n) => { for (let i = 0; i < n; i++) spawnParticle(world, x, y, kind); };
  world.addFloater = (x, y, text, colour) => addFloater(world, x, y, text, colour);
  world.dropItem = (id, x, y) => world.drops.push({ id, x, y, bob: rng() * 6.28 });

  scatterNodes(world);
  scatterDecor(world);
  for (let i = 0; i < 5; i++) spawnGlowhare(world);
  toast(world, 'Day 1 — gather before dark');
  return world;
}

function scatterNodes(world) {
  const rng = world.rng;
  const kinds = [
    ['tree', 64], ['rock', 30], ['bush', 34], ['bramble', 26], ['glowcap', 22],
  ];
  const placed = [];
  for (const [kind, count] of kinds) {
    for (let i = 0; i < count; i++) {
      for (let tries = 0; tries < 30; tries++) {
        const x = range(rng, world.border + 50, world.width - world.border - 50);
        const y = range(rng, world.border + 50, world.height - world.border - 50);
        if (dist(x, y, world.player.x, world.player.y) < 150) continue;
        if (inPond(world, x, y, 30)) continue;
        if (placed.some((p) => dist(x, y, p.x, p.y) < 74)) continue;
        placed.push({ x, y });
        world.nodes.push({
          kind, x, y, hp: NODE[kind].hp, maxHp: NODE[kind].hp,
          radius: NODE[kind].radius, regrowT: 0, shake: 0, seed: rng() * 100,
        });
        break;
      }
    }
  }
}

function scatterDecor(world) {
  const rng = world.rng;
  for (let i = 0; i < 520; i++) {
    const x = range(rng, world.border, world.width - world.border);
    const y = range(rng, world.border, world.height - world.border);
    if (inPond(world, x, y, 0)) continue;
    world.decor.push({ x, y, kind: intRange(rng, 0, 3), seed: rng() * 100, s: range(rng, 0.7, 1.4) });
  }
}

export function inPond(world, x, y, pad) {
  const p = world.pond;
  const dx = (x - p.x) / (p.rx + pad);
  const dy = (y - p.y) / (p.ry + pad);
  return dx * dx + dy * dy < 1;
}

/** Phase name and 0..1 progress for a cycle time. */
function phaseAt(cycleT) {
  let t = cycleT % CYCLE_TOTAL;
  for (const [name, len] of PHASES) {
    if (t < len) return { name, t: t / len };
    t -= len;
  }
  return { name: 'dawn', t: 0 };
}

/** Darkness 0 (full day) .. 1 (full night), smooth across dawn and dusk. */
export function darkness(world) {
  const { name, t } = phaseAt(world.cycleT);
  if (name === 'day') return 0;
  if (name === 'night') return 1;
  if (name === 'dusk') return t;
  return 1 - t; // dawn
}

function toast(world, text) {
  world.toasts.push({ text, life: 4.2 });
  if (world.toasts.length > 3) world.toasts.shift();
}

function addFloater(world, x, y, text, colour) {
  world.floaters.push({ x, y, text, colour: colour || '#eef6e9', life: 1.5 });
  if (world.floaters.length > 24) world.floaters.shift();
}

function spawnParticle(world, x, y, kind) {
  if (world.particles.length > 420) return;
  const rng = world.rng;
  const base = { x, y, kind, life: 0, size: range(rng, 2, 4.5) };
  if (kind === 'leaf') Object.assign(base, { vx: range(rng, -70, 70), vy: range(rng, -90, -20), maxLife: range(rng, 0.5, 1.1) });
  else if (kind === 'spark') Object.assign(base, { vx: range(rng, -110, 110), vy: range(rng, -110, 110), maxLife: range(rng, 0.25, 0.6) });
  else if (kind === 'ember') Object.assign(base, { vx: range(rng, -14, 14), vy: range(rng, -46, -22), maxLife: range(rng, 0.8, 1.8) });
  else if (kind === 'frost') Object.assign(base, { vx: range(rng, -24, 24), vy: range(rng, -30, 6), maxLife: range(rng, 0.5, 1) });
  else if (kind === 'spore') Object.assign(base, { vx: range(rng, -9, 9), vy: range(rng, -16, -5), maxLife: range(rng, 1.6, 3.2) });
  else Object.assign(base, { vx: range(rng, -30, 30), vy: range(rng, -40, 10), maxLife: 0.7 });
  world.particles.push(base);
}

function hurtPlayer(world, amount, fromX, fromY) {
  const p = world.player;
  if (p.invulnT > 0 || world.over) return;
  p.health -= amount;
  p.hurtT = 0.35;
  p.invulnT = PLAYER.hurtInvuln;
  const d = Math.max(1, dist(p.x, p.y, fromX, fromY));
  p.x += ((p.x - fromX) / d) * 16;
  p.y += ((p.y - fromY) / d) * 16;
  world.events.push('hurt');
  world.spawnBurst(p.x, p.y, 'spark', 6);
  if (p.health <= 0) {
    p.health = 0;
    world.over = 'dead';
    world.events.push('die');
  }
}

/** A lit campfire within reach (cooking, refuelling)? */
export function nearFire(world) {
  const p = world.player;
  return world.structures.some((s) => s.kind === 'campfire' && s.fuel > 0 && dist(p.x, p.y, s.x, s.y) < 110);
}

function nearestNode(world) {
  const p = world.player;
  let best = null;
  let bestD = PLAYER.gatherRange;
  for (const n of world.nodes) {
    if (n.hp <= 0) continue;
    const d = dist(p.x, p.y, n.x, n.y) - n.radius;
    if (d < bestD) { bestD = d; best = n; }
  }
  return best;
}

function gatherHit(world, node) {
  const spec = NODE[node.kind];
  const p = world.player;
  node.hp -= 1;
  node.shake = 1;
  let gained = spec.yieldPerHit;
  if (node.hp <= 0) {
    gained += spec.finalBonus;
    node.regrowT = spec.regrow;
    world.spawnBurst(node.x, node.y, 'leaf', 10);
  } else {
    world.spawnBurst(node.x, node.y - 8, 'leaf', 4);
  }
  addItem(p.inventory, spec.yieldItem, gained);
  world.stats.gathered += gained;
  addFloater(world, node.x, node.y - node.radius - 14, `+${gained} ${ITEMS[spec.yieldItem].name}`, ITEMS[spec.yieldItem].colour);
  world.events.push('gather');
}

function swingAttack(world, aimAngle) {
  const p = world.player;
  const hasSpear = countItem(p.inventory, 'spear') > 0;
  const damage = hasSpear ? PLAYER.spearDamage : PLAYER.bareDamage;
  p.attackCd = PLAYER.attackCooldown;
  p.swingT = 0.22;
  p.facing = aimAngle;
  world.events.push('swing');
  for (const c of world.creatures) {
    if (c.dead) continue;
    const d = dist(p.x, p.y, c.x, c.y);
    if (d > PLAYER.attackRange + c.radius) continue;
    const toC = Math.atan2(c.y - p.y, c.x - p.x);
    if (Math.abs(angleDiff(aimAngle, toC)) > PLAYER.attackArc / 2 && d > 30) continue;
    const died = damageCreature(world, c, damage, p.x, p.y);
    world.events.push('hit');
    if (died) {
      world.events.push('kill');
      if (c.kind === 'wisp') world.dropItem('glow', c.x, c.y);
    }
  }
}

function eatFood(world) {
  const p = world.player;
  const id = bestFood(p.inventory);
  if (!id) { addFloater(world, p.x, p.y - 30, 'Nothing to eat', '#e8a0a0'); return; }
  if (p.hunger > 96) { addFloater(world, p.x, p.y - 30, 'Full', '#b9cdb2'); return; }
  spendItems(p.inventory, { [id]: 1 });
  p.hunger = clamp(p.hunger + FOOD[id].hunger, 0, PLAYER.maxHunger);
  p.health = clamp(p.health + FOOD[id].health, 0, PLAYER.maxHealth);
  addFloater(world, p.x, p.y - 30, `+${FOOD[id].hunger} food`, '#f0c98a');
  world.events.push('eat');
}

function refuelFire(world) {
  const p = world.player;
  const fire = world.structures.find((s) => s.kind === 'campfire' && dist(p.x, p.y, s.x, s.y) < 100);
  if (!fire || countItem(p.inventory, 'wood') <= 0) return false;
  if (fire.fuel > FIRE.campfireFuelSeconds - 20) return false;
  spendItems(p.inventory, { wood: 1 });
  fire.fuel = Math.min(FIRE.campfireFuelSeconds, fire.fuel + 45);
  addFloater(world, fire.x, fire.y - 34, '+45s fire', '#ffb36b');
  world.events.push('refuel');
  return true;
}

/** Craft a tool or cook a meal. Returns true on success. */
export function craftToolOrMeal(world, recipeId) {
  const recipe = recipeById(recipeId);
  if (!recipe || recipe.kind === 'build') return false;
  if (craftBlocker(world.player.inventory, recipe, nearFire(world))) return false;
  craftItem(world.player.inventory, recipe);
  world.stats.crafted += 1;
  addFloater(world, world.player.x, world.player.y - 34, `${recipe.name} made`, '#ffe98a');
  world.events.push('craft');
  return true;
}

/** Can a buildable stand at (x, y)? Not in the pond, not overlapping things, in reach of the forager. */
export function canPlace(world, kind, x, y) {
  const p = world.player;
  if (dist(p.x, p.y, x, y) > 170) return false;
  if (x < world.border + 24 || x > world.width - world.border - 24) return false;
  if (y < world.border + 24 || y > world.height - world.border - 24) return false;
  if (inPond(world, x, y, 16)) return false;
  for (const n of world.nodes) if (n.hp > 0 && dist(x, y, n.x, n.y) < n.radius + 20) return false;
  for (const s of world.structures) if (dist(x, y, s.x, s.y) < 34) return false;
  return true;
}

/** Pay for and place a buildable. Returns true on success. */
export function placeStructure(world, kind, x, y) {
  const recipe = recipeById(kind);
  if (!recipe || recipe.kind !== 'build') return false;
  if (!canPlace(world, kind, x, y)) return false;
  if (craftBlocker(world.player.inventory, recipe, nearFire(world))) return false;
  spendItems(world.player.inventory, recipe.cost);
  const s = { kind, x, y, hp: kind === 'wall' ? WALL.hp : 999, seed: world.rng() * 100 };
  if (kind === 'campfire') s.fuel = FIRE.campfireFuelSeconds;
  world.structures.push(s);
  world.stats.built += 1;
  addFloater(world, x, y - 30, `${recipe.name} built`, '#ffe98a');
  world.events.push('place');
  return true;
}

function spawnAtEdge(world, kind) {
  const rng = world.rng;
  const p = world.player;
  for (let tries = 0; tries < 24; tries++) {
    const side = intRange(rng, 0, 3);
    const x = side === 0 ? world.border + 40 : side === 1 ? world.width - world.border - 40 : range(rng, world.border + 60, world.width - world.border - 60);
    const y = side === 2 ? world.border + 40 : side === 3 ? world.height - world.border - 40 : range(rng, world.border + 60, world.height - world.border - 60);
    if (dist(x, y, p.x, p.y) < 520) continue;
    const c = makeCreature(kind, x, y);
    c.orbitDir = chance(rng, 0.5) ? 1 : -1;
    world.creatures.push(c);
    return;
  }
}

function spawnGlowhare(world) {
  const rng = world.rng;
  const x = range(rng, world.border + 80, world.width - world.border - 80);
  const y = range(rng, world.border + 80, world.height - world.border - 80);
  if (inPond(world, x, y, 10)) return;
  world.creatures.push(makeCreature('glowhare', x, y));
}

function onPhaseChange(world, from, to) {
  if (to === 'night') {
    toast(world, `Night ${world.day} — the Thornbacks hunt`);
    world.events.push('night');
    const thornbacks = Math.min(6, 1 + Math.floor(world.day * 0.8));
    const wisps = world.day >= 2 ? Math.min(4, 1 + Math.floor(world.day / 2)) : 0;
    for (let i = 0; i < thornbacks; i++) spawnAtEdge(world, 'thornback');
    for (let i = 0; i < wisps; i++) spawnAtEdge(world, 'wisp');
    world.spawnT = 16;
  } else if (to === 'dawn') {
    world.nightsSurvived += 1;
    world.day += 1;
    // Night things flee the light.
    for (const c of world.creatures) {
      if (c.kind !== 'glowhare' && !c.dead) { c.dead = true; c.deathTime = 0.9; }
    }
    if (world.nightsSurvived >= NIGHTS_TO_WIN && !world.won) {
      world.won = true;
      world.over = 'won';
      world.events.push('win');
      toast(world, 'Seven nights survived — the Sporewood lets you go');
    } else {
      toast(world, `Dawn of day ${world.day}`);
    }
    world.events.push('dawn');
    if (chance(world.rng, WEATHER.rainChancePerDawn)) {
      world.rainLeft = range(world.rng, WEATHER.rainMinSeconds, WEATHER.rainMaxSeconds);
      toast(world, 'Spore rain is coming');
    }
  } else if (to === 'dusk') {
    toast(world, 'Dusk — get to firelight');
    world.events.push('dusk');
  }
}

function updateMeters(world, dt) {
  const p = world.player;
  const dark = darkness(world);
  p.hunger -= (PLAYER.hungerPerSecond + (p.sprinting && p.moving ? PLAYER.sprintHungerBonus : 0)) * dt;
  p.hunger = clamp(p.hunger, 0, PLAYER.maxHunger);

  const light = lightAt(world, p.x, p.y);
  let warmthDelta = 0;
  if (dark > 0.4) warmthDelta -= PLAYER.warmthLossNight * dark;
  if (world.rain > 0.25) warmthDelta -= PLAYER.warmthLossRain * world.rain;
  const fire = world.structures.find((s) => s.kind === 'campfire' && s.fuel > 0 && dist(p.x, p.y, s.x, s.y) < FIRE.campfireRadius);
  if (fire) warmthDelta += PLAYER.warmthGainFire * light;
  else if (light > 0.1) warmthDelta += PLAYER.warmthGainLantern;
  if (dark <= 0.4 && world.rain <= 0.25) warmthDelta += 7; // mild day air
  p.warmth = clamp(p.warmth + warmthDelta * dt, 0, PLAYER.maxWarmth);

  if (p.hunger <= 0) p.health -= PLAYER.starveDamage * dt;
  if (p.warmth <= 0) p.health -= PLAYER.coldDamage * dt;
  if (p.hunger > 45 && p.warmth > 40 && p.health > 0) {
    const resting = world.structures.some((s) => s.kind === 'leanto' && dist(p.x, p.y, s.x, s.y) < 70) && !p.moving;
    p.health = clamp(p.health + PLAYER.regenPerSecond * (resting ? 3 : 1) * dt, 0, PLAYER.maxHealth);
  }
  if (p.health <= 0 && !world.over) {
    p.health = 0;
    world.over = 'dead';
    world.events.push('die');
  }
}

function updatePlayer(world, input, dt) {
  const p = world.player;
  p.attackCd = Math.max(0, p.attackCd - dt);
  p.swingT = Math.max(0, p.swingT - dt);
  p.hurtT = Math.max(0, p.hurtT - dt);
  p.invulnT = Math.max(0, p.invulnT - dt);

  const aimAngle = Math.atan2(input.aimY - p.y, input.aimX - p.x);
  const mx = input.moveX;
  const my = input.moveY;
  const len = Math.hypot(mx, my);
  p.moving = len > 0.1;
  p.sprinting = !!input.sprint && p.moving;
  if (p.moving) {
    const speed = (p.sprinting ? PLAYER.sprintSpeed : PLAYER.speed) * (inPond(world, p.x, p.y, -6) ? 0.55 : 1);
    p.x += (mx / len) * speed * dt;
    p.y += (my / len) * speed * dt;
    p.facing = Math.atan2(my, mx);
    p.walkPhase += dt * (p.sprinting ? 13 : 9);
    p.gatherT = 0;
  }

  // Collide: border, nodes, structures.
  p.x = clamp(p.x, world.border + p.radius, world.width - world.border - p.radius);
  p.y = clamp(p.y, world.border + p.radius, world.height - world.border - p.radius);
  for (const n of world.nodes) {
    if (n.hp <= 0) continue;
    const d = dist(p.x, p.y, n.x, n.y);
    const min = p.radius + n.radius * 0.72;
    if (d > 0.01 && d < min) { p.x = n.x + ((p.x - n.x) / d) * min; p.y = n.y + ((p.y - n.y) / d) * min; }
  }
  for (const s of world.structures) {
    const sr = s.kind === 'wall' ? WALL.radius : 15;
    const d = dist(p.x, p.y, s.x, s.y);
    const min = p.radius + sr;
    if (d > 0.01 && d < min) { p.x = s.x + ((p.x - s.x) / d) * min; p.y = s.y + ((p.y - s.y) / d) * min; }
  }

  if (input.attack && p.attackCd <= 0) swingAttack(world, aimAngle);
  if (input.eat) eatFood(world);

  // Gather (hold) — or refuel a fire when no node is in reach.
  const node = nearestNode(world);
  if (input.gather && node) {
    p.facing = Math.atan2(node.y - p.y, node.x - p.x);
    if (p.gatherTarget !== node) { p.gatherTarget = node; p.gatherT = 0; }
    p.gatherT += dt;
    const swingTime = countItem(p.inventory, 'axe') > 0 ? PLAYER.axeGatherSeconds : PLAYER.gatherSeconds;
    if (p.gatherT >= swingTime) {
      p.gatherT = 0;
      gatherHit(world, node);
      if (node.hp <= 0) p.gatherTarget = null;
    }
  } else {
    p.gatherTarget = null;
    p.gatherT = 0;
    if (input.gatherPressed) refuelFire(world);
  }

  // Pickups.
  for (const d of world.drops) {
    if (dist(p.x, p.y, d.x, d.y) < 30) {
      d.taken = true;
      addItem(p.inventory, d.id, 1);
      world.stats.gathered += 1;
      addFloater(world, d.x, d.y - 18, `+1 ${ITEMS[d.id].name}`, ITEMS[d.id].colour);
      world.events.push('pickup');
    }
  }
  world.drops = world.drops.filter((d) => !d.taken);
}

function updateStructures(world, dt) {
  for (const s of world.structures) {
    if (s.kind === 'campfire' && s.fuel > 0) {
      s.fuel -= dt * (world.rain > 0.25 ? 1.35 : 1);
      if (world.rng() < dt * 9) spawnParticle(world, s.x + range(world.rng, -8, 8), s.y - 6, 'ember');
      if (s.fuel <= 0) { s.fuel = 0; addFloater(world, s.x, s.y - 30, 'Fire died', '#e8a0a0'); world.events.push('fireout'); }
    }
    if (s.kind === 'wall' && s.hp <= 0 && !s.broken) {
      s.broken = true;
      world.spawnBurst(s.x, s.y, 'leaf', 12);
      addFloater(world, s.x, s.y - 26, 'Wall breached!', '#e8a0a0');
      world.events.push('breach');
    }
  }
  world.structures = world.structures.filter((s) => !(s.kind === 'wall' && s.hp <= -30));
}

function updateNodes(world, dt) {
  const rainBoost = world.rain > 0.25 ? 1.6 : 1;
  for (const n of world.nodes) {
    n.shake = Math.max(0, n.shake - dt * 5);
    if (n.hp <= 0) {
      const boost = (n.kind === 'bush' || n.kind === 'glowcap') ? rainBoost : 1;
      n.regrowT -= dt * boost;
      if (n.regrowT <= 0) n.hp = n.maxHp;
    }
  }
}

function updateSpawns(world, dt) {
  if (world.phase === 'night') {
    world.spawnT -= dt;
    const hunters = world.creatures.filter((c) => !c.dead && c.kind !== 'glowhare').length;
    const cap = 3 + world.day;
    if (world.spawnT <= 0 && hunters < cap) {
      spawnAtEdge(world, chance(world.rng, 0.3) && world.day >= 2 ? 'wisp' : 'thornback');
      world.spawnT = range(world.rng, 14, 22);
    }
  }
  world.hareT -= dt;
  if (world.hareT <= 0) {
    world.hareT = 6;
    const hares = world.creatures.filter((c) => !c.dead && c.kind === 'glowhare').length;
    if (hares < 5) spawnGlowhare(world);
  }
}

function updateCamera(world, input, dt) {
  const p = world.player;
  const leadX = clamp((input.aimX - p.x) * 0.12, -70, 70);
  const leadY = clamp((input.aimY - p.y) * 0.12, -50, 50);
  const tx = clamp(p.x + leadX, VIEW.width / 2, world.width - VIEW.width / 2);
  const ty = clamp(p.y + leadY, VIEW.height / 2, world.height - VIEW.height / 2);
  const k = 1 - Math.pow(0.0015, dt);
  world.camera.x += (tx - world.camera.x) * k;
  world.camera.y += (ty - world.camera.y) * k;
}

/** Advance the world one fixed step. `input`: {moveX, moveY, sprint, gather, gatherPressed, attack, eat, aimX, aimY}. */
export function stepWorld(world, input, dt) {
  world.dt = dt;
  world.time += dt;
  world.cycleT += dt;
  const { name, t } = phaseAt(world.cycleT);
  if (name !== world.phase) onPhaseChange(world, world.phase, name);
  world.phase = name;
  world.phaseT = t;

  // Weather eases in and out.
  world.rainTarget = world.rainLeft > 0 ? 1 : 0;
  if (world.rainLeft > 0) world.rainLeft -= dt;
  world.rain += clamp(world.rainTarget - world.rain, -dt * 0.25, dt * 0.25);

  if (!world.over) {
    updatePlayer(world, input, dt);
    updateMeters(world, dt);
  }
  updateCreatures(world, dt);
  updateStructures(world, dt);
  updateNodes(world, dt);
  updateSpawns(world, dt);
  updateCamera(world, input, dt);

  // Ambient spores drifting on the air.
  if (world.rng() < dt * 7) {
    spawnParticle(world, world.camera.x + range(world.rng, -VIEW.width / 2, VIEW.width / 2), world.camera.y + range(world.rng, -VIEW.height / 2, VIEW.height / 2), 'spore');
  }
  for (const pt of world.particles) {
    pt.life += dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    if (pt.kind === 'leaf') pt.vy += 130 * dt;
  }
  world.particles = world.particles.filter((pt) => pt.life < pt.maxLife);
  for (const f of world.floaters) { f.life -= dt; f.y -= 26 * dt; }
  world.floaters = world.floaters.filter((f) => f.life > 0);
  for (const t2 of world.toasts) t2.life -= dt;
  world.toasts = world.toasts.filter((t2) => t2.life > 0);
}

/** Score for the game-over screen: nights weigh most. */
export function scoreOf(world) {
  return world.nightsSurvived * 100 + world.stats.kills * 12 + world.stats.built * 8 + world.stats.gathered;
}

/** After the seventh dawn the forager may walk on into endless nights. */
export function continueEndless(world) {
  if (world.over === 'won') {
    world.over = null;
    world.endless = true;
    toast(world, 'Endless nights — how long can you last?');
  }
}
