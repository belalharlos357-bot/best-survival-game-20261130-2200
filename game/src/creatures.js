// Creature behaviour. Each species answers the tide differently:
// crabs work the pools, hounds own the dry sand and drown out of the flood,
// jellydrifts ride the water in, and the Old One Below only surfaces when
// night, deep water and a storm agree.

import { WORLD, SPAWN, SURVIVAL } from './config.js';
import { CREATURES } from './data.js';
import { elevationAt, isSeaWater, isDeepWater, darknessAt, addFloater, spawnParticle } from './world.js';
import { clamp, dist2 } from './rng.js';

export function spawnCreatures(state) {
  const rng = state.rng;
  const place = (type, accept) => {
    for (let tries = 0; tries < 80; tries++) {
      const x = 60 + rng() * (WORLD.width - 120);
      const y = 60 + rng() * (WORLD.height - 120);
      if (!accept(elevationAt(state, x, y))) continue;
      const def = CREATURES[type];
      state.creatures.push({
        type, x, y, hp: def.hp, maxHp: def.hp,
        vx: 0, vy: 0, angle: rng() * Math.PI * 2,
        state: 'wander', timer: rng() * 3, hurtFlash: 0,
        homeX: x, homeY: y, phase: rng() * Math.PI * 2,
      });
      return;
    }
  };
  for (let i = 0; i < SPAWN.crabs; i++) place('tidecrab', (e) => e > 0.24 && e < 0.46);
  for (let i = 0; i < SPAWN.hounds; i++) place('shorehound', (e) => e > 0.52);
  for (let i = 0; i < SPAWN.jellies; i++) place('jellydrift', (e) => e < 0.30);
  for (let i = 0; i < SPAWN.gulls; i++) place('gull', () => true);
}

export function ensureLeviathan(state) {
  const night = darknessAt(state.dayPhase) > 0.7;
  const stormy = state.weather === 'storm';
  const exists = state.creatures.some((c) => c.type === 'leviathan');
  if (!exists && night && (stormy || state.flags.beaconLit)) {
    // Surface in deep water west of the player.
    const p = state.player;
    let x = clamp(p.x - 420, 80, WORLD.width - 80);
    let y = clamp(p.y, 80, WORLD.height - 80);
    for (let tries = 0; tries < 40 && !isDeepWater(state, x, y); tries++) {
      x = clamp(x - 60, 60, WORLD.width - 60);
      y = clamp(y + (state.rng() - 0.5) * 160, 60, WORLD.height - 60);
    }
    const def = CREATURES.leviathan;
    state.creatures.push({
      type: 'leviathan', x, y, hp: def.hp, maxHp: def.hp,
      vx: 0, vy: 0, angle: 0, state: 'circle', timer: 0, hurtFlash: 0,
      homeX: x, homeY: y, phase: 0,
    });
    addFloater(state, p.x, p.y - 60, 'SOMETHING MOVES BELOW', '#a8ecff');
  }
  if (exists && !night) {
    state.creatures = state.creatures.filter((c) => c.type !== 'leviathan');
  }
}

function moveToward(c, tx, ty, speed, dt) {
  const dx = tx - c.x;
  const dy = ty - c.y;
  const d = Math.hypot(dx, dy) || 1;
  c.vx = (dx / d) * speed;
  c.vy = (dy / d) * speed;
  c.angle = Math.atan2(dy, dx);
  c.x += c.vx * dt;
  c.y += c.vy * dt;
  return d;
}

function wander(c, state, dt, speed, roam = 130) {
  c.timer -= dt;
  if (c.timer <= 0) {
    c.timer = 1.2 + state.rng() * 2.4;
    c.wx = c.homeX + (state.rng() - 0.5) * roam * 2;
    c.wy = c.homeY + (state.rng() - 0.5) * roam * 2;
  }
  if (c.wx !== undefined) moveToward(c, c.wx, c.wy, speed * 0.45, dt);
}

function nearFirelight(state, x, y, extra = 0) {
  for (const b of state.buildings) {
    if (b.type === 'campfire' && (b.fuel ?? 0) > 0 && dist2(x, y, b.x, b.y) < (170 + extra) ** 2) return true;
    if (b.type === 'beacon' && state.flags.beaconLit && dist2(x, y, b.x, b.y) < (260 + extra) ** 2) return true;
  }
  const p = state.player;
  if (p && p.tools.lantern && dist2(x, y, p.x, p.y) < (150 + extra) ** 2) return true;
  return false;
}

export function updateCreatures(state, dt) {
  const p = state.player;
  const dark = darknessAt(state.dayPhase);
  ensureLeviathan(state);
  for (let i = state.creatures.length - 1; i >= 0; i--) {
    const c = state.creatures[i];
    const def = CREATURES[c.type];
    c.hurtFlash = Math.max(0, c.hurtFlash - dt * 4);
    c.phase += dt * 3;
    const dPlayer = Math.hypot(p.x - c.x, p.y - c.y);
    const inWater = isSeaWater(state, c.x, c.y);

    if (c.type === 'tidecrab') {
      if (dPlayer < 90) {
        // Flee sideways, crab-fashion.
        const away = Math.atan2(c.y - p.y, c.x - p.x) + Math.PI / 2;
        c.x += Math.cos(away) * def.speed * dt;
        c.y += Math.sin(away) * def.speed * dt;
        c.angle = away;
      } else wander(c, state, dt, def.speed, 90);
      // Crabs retreat to pool edges as the flood rises.
      if (inWater && state.tideTrend > 0) moveToward(c, c.x + 40, c.y - 20, def.speed * 0.6, dt);
    } else if (c.type === 'shorehound') {
      const bold = dark > 0.45 || state.dayPhase > 0.62;
      const playerInWater = isSeaWater(state, p.x, p.y) && !p.onRaft;
      if (inWater) {
        // Hounds cannot swim: scramble for dry sand.
        moveToward(c, c.x + 90, c.y - 40, def.speed * 0.8, dt);
        c.hp -= dt * 2;
      } else if (bold && dPlayer < 330 && !playerInWater) {
        if (nearFirelight(state, c.x, c.y) && dPlayer > 70) {
          // Circle the firelight, waiting for it to die.
          const a = Math.atan2(c.y - p.y, c.x - p.x) + dt * 0.7;
          moveToward(c, p.x + Math.cos(a) * 150, p.y + Math.sin(a) * 150, def.speed, dt);
        } else {
          moveToward(c, p.x, p.y, def.speed, dt);
          if (dPlayer < def.radius + 16 && p.hurtCooldown <= 0) {
            hurtPlayer(state, SURVIVAL.houndDamage, c.x, c.y);
          }
        }
      } else wander(c, state, dt, def.speed, 180);
    } else if (c.type === 'jellydrift') {
      // Ride the tide: pushed inland while flooding, seaward while ebbing.
      const drift = state.tideTrend * 9000;
      c.x += clamp(drift, -26, 26) * dt;
      c.y += Math.sin(c.phase * 0.6) * 9 * dt;
      if (!inWater) moveToward(c, c.x - 120, c.y, def.speed, dt);
      if (dPlayer < def.radius + 14 && p.hurtCooldown <= 0 && !p.onRaft) {
        hurtPlayer(state, SURVIVAL.jellyStingDamage, c.x, c.y);
        p.slowTimer = SURVIVAL.jellyStingSlow;
        addFloater(state, p.x, p.y - 30, 'STUNG!', '#7fe8d8');
      }
    } else if (c.type === 'leviathan') {
      c.timer -= dt;
      if (c.state === 'circle') {
        const a = c.phase * 0.24;
        const cx = p.onRaft ? p.x : clamp(p.x - 160, 100, WORLD.width - 100);
        moveToward(c, cx + Math.cos(a) * 190, p.y + Math.sin(a) * 150, def.speed * 0.7, dt);
        if (c.timer <= 0) { c.state = 'lunge'; c.timer = 1.6; }
      } else if (c.state === 'lunge') {
        moveToward(c, p.x, p.y, def.speed * 2.1, dt);
        if (dPlayer < def.radius + 18 && p.hurtCooldown <= 0) {
          hurtPlayer(state, SURVIVAL.leviathanDamage, c.x, c.y);
          if (p.onRaft) damageRaft(state, 26);
          c.state = 'circle'; c.timer = 5 + state.rng() * 3;
        }
        if (c.timer <= 0) { c.state = 'circle'; c.timer = 4 + state.rng() * 3; }
      }
      if (!isDeepWater(state, c.x, c.y)) moveToward(c, c.x - 200, c.y, def.speed, dt);
    } else if (c.type === 'gull') {
      wander(c, state, dt, def.speed, 320);
      c.y += Math.sin(c.phase * 2.2) * 12 * dt;
    }

    c.x = clamp(c.x, 24, WORLD.width - 24);
    c.y = clamp(c.y, 24, WORLD.height - 24);

    if (c.hp <= 0) {
      killCreature(state, c);
      state.creatures.splice(i, 1);
    }
  }
  respawnAmbient(state, dt);
}

function respawnAmbient(state, dt) {
  state._respawnTimer = (state._respawnTimer ?? 0) - dt;
  if (state._respawnTimer > 0) return;
  state._respawnTimer = 12;
  const count = (t) => state.creatures.filter((c) => c.type === t).length;
  const rng = state.rng;
  const addOne = (type, accept) => {
    for (let tries = 0; tries < 40; tries++) {
      const x = 60 + rng() * (WORLD.width - 120);
      const y = 60 + rng() * (WORLD.height - 120);
      if (!accept(elevationAt(state, x, y))) continue;
      const def = CREATURES[type];
      state.creatures.push({
        type, x, y, hp: def.hp, maxHp: def.hp, vx: 0, vy: 0,
        angle: rng() * Math.PI * 2, state: 'wander', timer: 1,
        hurtFlash: 0, homeX: x, homeY: y, phase: rng() * 6,
      });
      return;
    }
  };
  if (count('tidecrab') < SPAWN.crabs) addOne('tidecrab', (e) => e > 0.24 && e < 0.46);
  if (count('shorehound') < SPAWN.hounds) addOne('shorehound', (e) => e > 0.52);
  if (count('jellydrift') < SPAWN.jellies) addOne('jellydrift', (e) => e < 0.30);
}

export function hurtPlayer(state, damage, fromX, fromY) {
  const p = state.player;
  if (p.hurtCooldown > 0 || state.flags.dead) return;
  p.health -= damage;
  p.hurtCooldown = 0.75;
  const a = Math.atan2(p.y - fromY, p.x - fromX);
  p.x += Math.cos(a) * 18;
  p.y += Math.sin(a) * 18;
  addFloater(state, p.x, p.y - 34, `-${Math.round(damage)} HP`, '#e2483d');
  spawnParticle(state, p.x, p.y, 'splash');
  if (p.health <= 0) {
    p.health = 0;
    state.flags.dead = true;
  }
}

function damageRaft(state, damage) {
  const raft = state.buildings.find((b) => b.type === 'raft' && state.player.onRaft === b);
  if (raft) {
    raft.hp -= damage;
    addFloater(state, raft.x, raft.y - 40, 'RAFT CRACKING!', '#f2c94c');
    if (raft.hp <= 0) {
      state.player.onRaft = null;
      state.buildings = state.buildings.filter((b) => b !== raft);
      addFloater(state, state.player.x, state.player.y - 40, 'THE RAFT IS GONE', '#e2483d');
    }
  }
}

export function killCreature(state, c) {
  const def = CREATURES[c.type];
  state.stats.kills += 1;
  for (const [item, n] of Object.entries(def.drops)) {
    for (let i = 0; i < n; i++) {
      state.pickups.push({
        item, x: c.x + (state.rng() - 0.5) * 30, y: c.y + (state.rng() - 0.5) * 30,
        bob: state.rng() * 6,
      });
    }
  }
  addFloater(state, c.x, c.y - 26, def.name.toUpperCase() + ' DOWN', '#f3e9cf');
  for (let i = 0; i < 6; i++) spawnParticle(state, c.x, c.y, 'splash');
  if (c.type === 'leviathan') addFloater(state, c.x, c.y - 50, 'IT DROPS A PEARL OF LIGHT', '#a8ecff');
}

export function damageCreature(state, c, damage, fromX, fromY) {
  c.hp -= damage;
  c.hurtFlash = 1;
  const a = Math.atan2(c.y - fromY, c.x - fromX);
  c.x += Math.cos(a) * 14;
  c.y += Math.sin(a) * 14;
  addFloater(state, c.x, c.y - 24, `-${Math.round(damage)}`, '#ffd9a0');
}
