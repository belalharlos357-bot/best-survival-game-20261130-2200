// The warden: movement across sand, shallows and raft; gathering that
// answers the tide; hunger and thirst that make every flood a decision.

import { PLAYER, WORLD, SURVIVAL } from './config.js';
import { TOOLS } from './data.js';
import {
  elevationAt, isSeaWater, isPoolWater, isDeepWater, announce, addFloater, spawnParticle,
} from './world.js';
import { damageCreature } from './creatures.js';
import { giveItem, eatBestFood, checkObjectives } from './crafting.js';
import { clamp } from './rng.js';

export function createPlayer(state, spawn) {
  return {
    x: spawn.x, y: spawn.y,
    vx: 0, vy: 0,
    angle: -Math.PI / 2,
    health: PLAYER.maxHealth,
    hunger: 82,
    thirst: 78,
    inventory: { driftwood: 1, stone: 0, shell: 0, fiber: 0, kelp: 0, crabmeat: 0, fish: 0, berry: 0, pearl: 0, glowgel: 0, plank: 0, rope: 0, cookedfish: 0, roastcrab: 0, leviathanPearl: 0 },
    tools: { knife: false, spear: false, lantern: false },
    hurtCooldown: 0,
    attackCooldown: 0,
    gatherTimer: 0,
    gatherTarget: null,
    slowTimer: 0,
    onRaft: null,
    swingTimer: 0,
    walkPhase: 0,
    moving: false,
    swimming: false,
  };
}

export function playerSpeed(state) {
  const p = state.player;
  if (p.onRaft) return PLAYER.raftSpeed;
  if (p.swimming) return PLAYER.swimSpeed;
  return PLAYER.walkSpeed;
}

function blockedByBuilding(state, x, y) {
  for (const b of state.buildings) {
    if (b.type === 'raft') continue;
    const r = b.type === 'stiltHut' ? 30 : 16;
    if (Math.hypot(b.x - x, b.y - y) < r) return true;
  }
  return false;
}

export function updatePlayer(state, input, dt) {
  const p = state.player;
  if (state.flags.dead || state.flags.won) return;
  p.hurtCooldown = Math.max(0, p.hurtCooldown - dt);
  p.attackCooldown = Math.max(0, p.attackCooldown - dt);
  p.swingTimer = Math.max(0, p.swingTimer - dt);
  p.slowTimer = Math.max(0, p.slowTimer - dt);

  const inSea = isSeaWater(state, p.x, p.y);
  const inPool = isPoolWater(state, p.x, p.y);
  p.swimming = inSea && !p.onRaft;

  // --- movement -----------------------------------------------------------
  let mx = input.moveX;
  let my = input.moveY;
  const len = Math.hypot(mx, my);
  p.moving = len > 0.1;
  if (p.moving) {
    mx /= len; my /= len;
    const sprint = input.sprint && !p.swimming && p.hunger > 4;
    let speed = playerSpeed(state);
    if (sprint) speed = PLAYER.sprintSpeed;
    if (p.slowTimer > 0) speed *= 0.55;
    const nx = clamp(p.x + mx * speed * dt, 20, WORLD.width - 20);
    const ny = clamp(p.y + my * speed * dt, 20, WORLD.height - 20);
    if (p.onRaft) {
      // The raft only floats where the water carries it.
      if (elevationAt(state, nx, ny) < state.tideLevel + 0.02) {
        p.x = nx; p.y = ny;
        p.onRaft.x = nx; p.onRaft.y = ny;
      }
    } else if (!blockedByBuilding(state, nx, ny)) {
      p.x = nx; p.y = ny;
    }
    p.walkPhase += dt * (sprint ? 13 : 9);
    p.hunger -= (sprint ? PLAYER.sprintHungerRate : PLAYER.hungerRate) * dt;
    if (p.swimming && state.rng() < dt * 3) spawnParticle(state, p.x, p.y + 8, 'splash');
  } else {
    p.hunger -= PLAYER.hungerRate * 0.45 * dt;
  }
  p.thirst -= PLAYER.thirstRate * dt * (state.weather === 'clear' ? 1.15 : 0.8);

  // Aim follows the mouse; movement turns the body when not aiming.
  if (input.aimX !== null && input.aimX !== undefined) {
    p.angle = Math.atan2(input.aimY - p.y, input.aimX - p.x);
  } else if (p.moving) {
    p.angle = Math.atan2(my, mx);
  }

  // --- raft boarding --------------------------------------------------------
  if (input.board) {
    if (p.onRaft) {
      p.onRaft = null;
      addFloater(state, p.x, p.y - 32, 'ASHORE', '#f3e9cf');
    } else {
      const raft = state.buildings.find(
        (b) => b.type === 'raft' && Math.hypot(b.x - p.x, b.y - p.y) < 52,
      );
      if (raft) {
        p.onRaft = raft;
        p.x = raft.x; p.y = raft.y;
        addFloater(state, p.x, p.y - 32, 'ABOARD THE RAFT', '#f3e9cf');
      }
    }
  }

  // --- gathering ------------------------------------------------------------
  updateGathering(state, input, dt, inSea, inPool);

  // --- combat -----------------------------------------------------------------
  if (input.attack && p.attackCooldown <= 0) {
    p.attackCooldown = PLAYER.attackCooldown;
    p.swingTimer = 0.22;
    const damage = p.tools.spear ? TOOLS.spear.damage : p.tools.knife ? TOOLS.knife.damage : PLAYER.handDamage;
    const reach = p.tools.spear ? TOOLS.spear.reach : PLAYER.attackRange;
    let hitAny = false;
    for (const c of state.creatures) {
      const d = Math.hypot(c.x - p.x, c.y - p.y);
      if (d > reach + 16) continue;
      let da = Math.atan2(c.y - p.y, c.x - p.x) - p.angle;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      if (Math.abs(da) < PLAYER.attackArc / 2) {
        damageCreature(state, c, damage, p.x, p.y);
        hitAny = true;
      }
    }
    if (hitAny) spawnParticle(state, p.x + Math.cos(p.angle) * 30, p.y + Math.sin(p.angle) * 30, 'splash');
    state.lastAttackAt = state.time;
  }

  // --- eating and drinking ------------------------------------------------------
  if (input.eat) eatBestFood(state);
  if (input.drink) {
    if (state.weather === 'rain' || state.weather === 'storm') {
      p.thirst = Math.min(100, p.thirst + SURVIVAL.rainThirstRelief * dt * 8);
    } else if (inPool || inSea) {
      announce(state, 'SEA WATER ONLY MAKES IT WORSE - EAT BERRIES OR WAIT FOR RAIN');
    }
  }

  // --- pickups ---------------------------------------------------------------------
  for (let i = state.pickups.length - 1; i >= 0; i--) {
    const pk = state.pickups[i];
    if (Math.hypot(pk.x - p.x, pk.y - p.y) < 30) {
      giveItem(state, pk.item, 1);
      addFloater(state, p.x, p.y - 30, `+1 ${pk.item.toUpperCase()}`, '#f2c94c');
      state.pickups.splice(i, 1);
      checkObjectives(state);
    }
  }

  // --- campfire fueling ---------------------------------------------------------------
  if (input.fuel) {
    const fire = state.buildings.find(
      (b) => b.type === 'campfire' && Math.hypot(b.x - p.x, b.y - p.y) < 70,
    );
    if (fire && (p.inventory.driftwood ?? 0) > 0) {
      p.inventory.driftwood -= 1;
      fire.fuel = Math.min(SURVIVAL.campfireBurnSeconds * 1.6, (fire.fuel ?? 0) + SURVIVAL.campfireFuelPerWood);
      addFloater(state, fire.x, fire.y - 34, 'FIRE FED', '#f2c94c');
    }
  }

  // --- survival bookkeeping --------------------------------------------------------------
  p.hunger = clamp(p.hunger, 0, PLAYER.maxHunger);
  p.thirst = clamp(p.thirst, 0, PLAYER.maxThirst);
  const nearHut = state.buildings.some(
    (b) => b.type === 'stiltHut' && Math.hypot(b.x - p.x, b.y - p.y) < 60,
  );
  const nearFire = state.buildings.some(
    (b) => b.type === 'campfire' && (b.fuel ?? 0) > 0 && Math.hypot(b.x - p.x, b.y - p.y) < 90,
  );
  if (p.hunger <= 0 || p.thirst <= 0) {
    p.health -= PLAYER.starveDamage * dt;
    if (state.rng() < dt * 0.5) {
      announce(state, p.hunger <= 0 ? 'YOU ARE STARVING - EAT SOMETHING' : 'YOU ARE PARCHED - FIND RAIN OR BERRIES');
    }
  } else if (p.hunger > 35 && p.thirst > 25) {
    p.health += (nearHut ? SURVIVAL.hutRestRegen : nearFire ? PLAYER.regenRate * 1.4 : PLAYER.regenRate) * dt;
  }
  if (isDeepWater(state, p.x, p.y) && !p.onRaft) {
    p.health -= 1.1 * dt; // cold, dark and far from shore
    if (state.rng() < dt * 0.4) announce(state, 'DEEP WATER - THE COLD BITES. BUILD A RAFT');
  }
  p.health = clamp(p.health, 0, PLAYER.maxHealth);
  if (p.health <= 0) state.flags.dead = true;
}

function nodeAvailable(state, node) {
  if (node.amount <= 0) return false;
  const e = elevationAt(state, node.x, node.y);
  if (node.type === 'pearlspot') return e < state.tideLevel; // flood uncovers pearls
  if (node.type === 'kelp') return e < state.tideLevel + 0.05;
  return e >= state.tideLevel - 0.03; // land nodes drown at high tide
}

function updateGathering(state, input, dt, inSea, inPool) {
  const p = state.player;
  // Fish and crabs by hand in the pools: standing in pool water and gathering
  // works the pool itself.
  let target = null;
  let best = PLAYER.gatherRange;
  for (const node of state.nodes) {
    if (!nodeAvailable(state, node)) continue;
    const d = Math.hypot(node.x - p.x, node.y - p.y);
    if (d < best) { best = d; target = node; }
  }
  p.gatherTarget = target;
  p.poolFishing = inPool || (inSea && !isDeepWater(state, p.x, p.y));
  if (!input.gather) { p.gatherTimer = 0; p.fishTimer = 0; return; }
  const speedBonus = p.tools.knife ? 1 + TOOLS.knife.gatherBonus : 1;
  if (!target && p.poolFishing) {
    // Hand-fishing works, but the pool empties around you: a catch takes
    // patience, and half the splashes are nothing at all.
    p.fishTimer = (p.fishTimer ?? 0) + dt * speedBonus;
    if (p.fishTimer < 2.4) return;
    p.fishTimer = 0;
    if (state.rng() < 0.55) {
      const catchItem = state.rng() < 0.62 ? 'fish' : 'crabmeat';
      giveItem(state, catchItem, 1);
      state.stats.gathered += 1;
      addFloater(state, p.x, p.y - 30, `+1 ${catchItem.toUpperCase()}`, '#b9d6e2');
      checkObjectives(state);
    } else {
      addFloater(state, p.x, p.y - 30, 'IT SLIPS AWAY', '#9fd8d2');
    }
    spawnParticle(state, p.x, p.y + 6, 'splash');
    return;
  }
  p.gatherTimer += dt * speedBonus;
  if (p.gatherTimer < PLAYER.gatherTime) return;
  p.gatherTimer = 0;
  if (target) {
    target.amount -= 1;
    if (target.amount <= 0) target.respawn = 55;
    giveItem(state, target.yieldItem, 1);
    state.stats.gathered += 1;
    addFloater(state, target.x, target.y - 24, `+1 ${target.yieldItem.toUpperCase()}`, '#f2c94c');
    spawnParticle(state, target.x, target.y, 'splash');
    checkObjectives(state);
  }
}
