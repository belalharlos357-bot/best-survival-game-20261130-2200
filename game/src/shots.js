// Staged screenshot scenes behind ?shot=night|day|rain|title. Each scene is
// played forward through the real simulation — materials are granted, structures
// are placed through the same code a player uses, and a scripted forager acts —
// so the frame is a genuine moment of the game, identical for a given seed.

import { CYCLE, STEP } from './config.js';
import { addItem } from './crafting.js';
import { makeCreature } from './creatures.js';
import { placeStructure, stepWorld } from './world.js';
import { dist } from './rng.js';

function idleInput(world) {
  const p = world.player;
  return {
    moveX: 0, moveY: 0, sprint: false, gather: false, gatherPressed: false,
    attack: false, eat: false, aimX: p.x + 120, aimY: p.y,
  };
}

function run(world, seconds, inputFn) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) stepWorld(world, inputFn(world, i * STEP), STEP);
}

function grant(world, items) {
  for (const [id, n] of Object.entries(items)) addItem(world.player.inventory, id, n);
}

function setCycle(world, phaseStart, intoPhase) {
  const order = ['dawn', 'day', 'dusk', 'night'];
  let t = intoPhase;
  for (const name of order) {
    if (name === phaseStart) break;
    t += CYCLE[name];
  }
  world.cycleT = t;
  world.phase = phaseStart;
  world.toasts.length = 0;
  world.floaters.length = 0;
}

/** A forager who stands his ground by the fire and swings at whatever lunges in. */
function defenderInput(world) {
  const input = idleInput(world);
  const p = world.player;
  let nearest = null;
  let bestD = Infinity;
  for (const c of world.creatures) {
    if (c.dead || c.kind === 'glowhare') continue;
    const d = dist(p.x, p.y, c.x, c.y);
    if (d < bestD) { bestD = d; nearest = c; }
  }
  if (nearest) {
    input.aimX = nearest.x;
    input.aimY = nearest.y;
    if (bestD < 95) input.attack = true;
    // Step toward a beast that is circling just out of reach, but stay near the fire.
    if (bestD > 120 && bestD < 210) {
      input.moveX = Math.sign(nearest.x - p.x) * 0.6;
      input.moveY = Math.sign(nearest.y - p.y) * 0.6;
    }
  }
  return input;
}

function stageNight(world) {
  const p = world.player;
  grant(world, { wood: 22, shard: 8, fiber: 12, glow: 3, cap: 3, meat: 1, meal: 1, axe: 1, spear: 1 });
  placeStructure(world, 'campfire', p.x + 46, p.y + 18);
  placeStructure(world, 'lantern', p.x - 88, p.y - 30);
  placeStructure(world, 'wall', p.x + 120, p.y - 52);
  placeStructure(world, 'wall', p.x + 128, p.y + 26);
  placeStructure(world, 'wall', p.x + 96, p.y + 88);
  placeStructure(world, 'leanto', p.x - 104, p.y + 64);
  p.health = 72;
  p.hunger = 58;
  p.warmth = 60;
  world.day = 3;
  world.nightsSurvived = 2;
  setCycle(world, 'night', 24);
  const t1 = makeCreature('thornback', p.x + 268, p.y - 60);
  t1.orbitDir = 1;
  const t2 = makeCreature('thornback', p.x + 240, p.y + 130);
  t2.orbitDir = -1;
  const w1 = makeCreature('wisp', p.x - 230, p.y - 150);
  const w2 = makeCreature('wisp', p.x + 190, p.y - 190);
  world.creatures.push(t1, t2, w1, w2);
  run(world, 5, defenderInput);
  // Final beat: a thornback lunges out of the dark at the fire's edge and the
  // forager answers with the spear — the frame catches both mid-motion.
  const lunger = world.creatures.find((c) => c.kind === 'thornback' && !c.dead);
  if (lunger) {
    lunger.x = p.x + 148;
    lunger.y = p.y - 34;
    lunger.state = 'lunge';
    lunger.stateTime = 0.42;
    const a = Math.atan2(p.y - lunger.y, p.x - lunger.x);
    lunger.vx = Math.cos(a) * 265;
    lunger.vy = Math.sin(a) * 265;
    lunger.facing = a;
  }
  world.dropItem('glow', p.x - 18, p.y + 10);
  run(world, 0.3, (w) => {
    const input = defenderInput(w);
    input.attack = true;
    return input;
  });
  return { screen: 'play', craftOpen: false, placing: null };
}

function stageDay(world) {
  const p = world.player;
  grant(world, { wood: 3, shard: 2, fiber: 1, cap: 1, axe: 1 });
  setCycle(world, 'day', 40);
  // Walk to the nearest tree and chop it.
  let tree = null;
  let bestD = Infinity;
  for (const n of world.nodes) {
    if (n.kind !== 'tree') continue;
    const d = dist(p.x, p.y, n.x, n.y);
    if (d < bestD) { bestD = d; tree = n; }
  }
  run(world, 4.5, (w) => {
    const input = idleInput(w);
    const d = dist(w.player.x, w.player.y, tree.x, tree.y);
    if (d > 52) {
      input.moveX = Math.sign(tree.x - w.player.x);
      input.moveY = Math.sign(tree.y - w.player.y);
    } else {
      input.gather = true;
      input.aimX = tree.x;
      input.aimY = tree.y;
    }
    return input;
  });
  const hare = makeCreature('glowhare', p.x + 130, p.y + 70);
  world.creatures.push(hare);
  // End mid-chop: keep gathering (retargeting as trees fall) until a fresh
  // "+1 Timber" lands, so the frame carries the floater and the gather bar.
  const gatheredBefore = world.stats.gathered;
  for (let i = 0; i < 3 / STEP && world.stats.gathered === gatheredBefore; i++) {
    let target = null;
    let best = Infinity;
    for (const n of world.nodes) {
      if (n.kind !== 'tree' || n.hp <= 0) continue;
      const d = dist(p.x, p.y, n.x, n.y);
      if (d < best) { best = d; target = n; }
    }
    const input = idleInput(world);
    if (target) {
      input.aimX = target.x;
      input.aimY = target.y;
      if (best > 52) {
        input.moveX = Math.sign(target.x - p.x);
        input.moveY = Math.sign(target.y - p.y);
      } else {
        input.gather = true;
      }
    }
    stepWorld(world, input, STEP);
  }
  run(world, 0.08, (w) => {
    const input = idleInput(w);
    input.gather = true;
    return input;
  });
  return { screen: 'play', craftOpen: true, placing: null };
}

function stageRain(world) {
  const p = world.player;
  grant(world, { wood: 5, shard: 2, fiber: 2, cap: 2, spear: 1 });
  placeStructure(world, 'campfire', p.x - 70, p.y + 40);
  p.health = 76;
  p.hunger = 52;
  p.warmth = 57;
  world.day = 2;
  world.nightsSurvived = 1;
  setCycle(world, 'dusk', 12);
  world.rainLeft = 60;
  world.rain = 1;
  const t1 = makeCreature('thornback', p.x + 205, p.y - 40);
  t1.orbitDir = 1;
  t1.hp = 150; // a prime beast: still standing, health bar showing, when the frame lands
  t1.maxHp = 150;
  world.creatures.push(t1);
  run(world, 1.3, (w) => {
    const input = defenderInput(w);
    // Close with the beast for a mid-swing frame.
    const c = w.creatures.find((cr) => cr.kind === 'thornback' && !cr.dead);
    if (c && dist(w.player.x, w.player.y, c.x, c.y) > 70) {
      input.moveX = Math.sign(c.x - w.player.x);
      input.moveY = Math.sign(c.y - w.player.y);
    }
    return input;
  });
  // Final beat: spear mid-swing, beast still standing.
  run(world, 0.12, (w) => {
    const input = defenderInput(w);
    input.attack = true;
    return input;
  });
  return { screen: 'play', craftOpen: false, placing: null };
}

function stageTitle(world) {
  setCycle(world, 'dawn', 6);
  run(world, 3, idleInput);
  return { screen: 'title', craftOpen: false, placing: null };
}

/** Set `world` to the named scene; returns the screen/UI state to draw over it. */
export function stageShot(name, world) {
  if (name === 'day') return stageDay(world);
  if (name === 'rain') return stageRain(world);
  if (name === 'title') return stageTitle(world);
  return stageNight(world);
}
