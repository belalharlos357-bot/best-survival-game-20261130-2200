// The Sporewood's creatures and their behaviour:
//  - Thornback: a spined boar-beast. By day it keeps to the deep wood; at night it
//    hunts the forager but will not cross firelight — it circles the light and lunges
//    when the forager strays near the edge.
//  - Wisp: a drifting cold light. It floats over walls, homes in slowly, and drains
//    warmth on contact. Firelight dims and slows it.
//  - Glowhare: harmless prey. Flees the forager; drops meat.

import { CREATURE, FIRE, WALL } from './config.js';
import { clamp, dist, range } from './rng.js';

export function makeCreature(kind, x, y) {
  const stats = CREATURE[kind];
  return {
    kind, x, y, vx: 0, vy: 0,
    hp: stats.hp, maxHp: stats.hp,
    radius: stats.radius,
    facing: 0, walkPhase: Math.random() * 6.28,
    state: 'wander', stateTime: 0,
    wanderAngle: Math.random() * 6.28,
    hurtFlash: 0, lungeCd: 0, touchCd: 0,
    dead: false, deathTime: 0,
  };
}

/** Push a creature out of walls and the world border (wisps fly over walls). */
function collide(c, world) {
  const r = c.radius;
  c.x = clamp(c.x, world.border + r, world.width - world.border - r);
  c.y = clamp(c.y, world.border + r, world.height - world.border - r);
  if (c.kind === 'wisp') return;
  for (const s of world.structures) {
    if (s.kind !== 'wall' || s.hp <= 0) continue;
    const d = dist(c.x, c.y, s.x, s.y);
    const min = r + WALL.radius;
    if (d > 0.01 && d < min) {
      c.x = s.x + ((c.x - s.x) / d) * min;
      c.y = s.y + ((c.y - s.y) / d) * min;
      // A thornback stuck against a wall chews it.
      if (c.kind === 'thornback' && c.state === 'hunt') s.hp -= 9 * world.dt;
    }
  }
}

/** Is (x, y) inside any lit campfire or lantern light? Returns the strongest light 0..1. */
export function lightAt(world, x, y) {
  let best = 0;
  for (const s of world.structures) {
    if (s.kind === 'campfire' && s.fuel > 0) {
      const t = 1 - dist(x, y, s.x, s.y) / FIRE.campfireRadius;
      if (t > best) best = t;
    } else if (s.kind === 'lantern') {
      const t = 1 - dist(x, y, s.x, s.y) / FIRE.lanternRadius;
      if (t > best) best = t * 0.8;
    }
  }
  return clamp(best, 0, 1);
}

function updateThornback(c, world, dt) {
  const p = world.player;
  const stats = CREATURE.thornback;
  const d = dist(c.x, c.y, p.x, p.y);
  const night = world.phase === 'night' || world.phase === 'dusk';
  c.lungeCd -= dt;

  if (c.state === 'lunge') {
    c.stateTime -= dt;
    if (c.stateTime <= 0) { c.state = 'hunt'; c.lungeCd = 1.6; }
  } else if (night && d < stats.sight) {
    c.state = 'hunt';
    const myLight = lightAt(world, c.x, c.y);
    const playerLight = lightAt(world, p.x, p.y);
    const toPlayer = Math.atan2(p.y - c.y, p.x - c.x);
    if (playerLight > 0.05 && d > 46) {
      // Circle the firelight, looking for a way in.
      const orbit = toPlayer + Math.PI / 2 * (c.orbitDir || 1);
      c.vx = Math.cos(orbit) * stats.speed * 0.55;
      c.vy = Math.sin(orbit) * stats.speed * 0.55;
      c.facing = toPlayer;
      if (d < 120 && c.lungeCd <= 0 && myLight < 0.35) {
        c.state = 'lunge'; c.stateTime = 0.42;
        c.vx = Math.cos(toPlayer) * stats.lungeSpeed;
        c.vy = Math.sin(toPlayer) * stats.lungeSpeed;
      }
    } else {
      c.vx = Math.cos(toPlayer) * stats.speed;
      c.vy = Math.sin(toPlayer) * stats.speed;
      c.facing = toPlayer;
    }
  } else {
    c.state = 'wander';
    c.stateTime -= dt;
    if (c.stateTime <= 0) { c.stateTime = range(world.rng, 1.5, 4); c.wanderAngle = range(world.rng, 0, 6.28); }
    c.vx = Math.cos(c.wanderAngle) * stats.speed * 0.3;
    c.vy = Math.sin(c.wanderAngle) * stats.speed * 0.3;
    c.facing = c.wanderAngle;
  }

  // Bite: contact hurts the forager (their invulnerability window spaces the hits).
  if (d < c.radius + p.radius + 4 && c.state !== 'wander') {
    world.hurtPlayer(stats.damage, c.x, c.y);
  }
}

function updateWisp(c, world, dt) {
  const p = world.player;
  const stats = CREATURE.wisp;
  const d = dist(c.x, c.y, p.x, p.y);
  const light = lightAt(world, c.x, c.y);
  const toPlayer = Math.atan2(p.y - c.y, p.x - c.x);
  const drift = Math.sin(world.time * 1.7 + c.walkPhase) * 0.7;
  const speed = stats.speed * (1 - light * 0.55);
  if (d > 26) {
    c.vx = Math.cos(toPlayer + drift * 0.4) * speed;
    c.vy = Math.sin(toPlayer + drift * 0.4) * speed;
  } else {
    // Hover on the forager, drinking warmth.
    c.vx = Math.cos(toPlayer + Math.PI / 2) * 30;
    c.vy = Math.sin(toPlayer + Math.PI / 2) * 30;
    p.warmth = Math.max(0, p.warmth - stats.warmthDrain * dt * (1 - light * 0.7));
    if (world.rng() < dt * 6) world.spawnParticle(p.x, p.y - 10, 'frost');
  }
  c.facing = toPlayer;
}

function updateGlowhare(c, world, dt) {
  const p = world.player;
  const stats = CREATURE.glowhare;
  const d = dist(c.x, c.y, p.x, p.y);
  if (d < 150) {
    const away = Math.atan2(c.y - p.y, c.x - p.x);
    const hop = 0.55 + 0.45 * Math.sin(world.time * 9 + c.walkPhase);
    c.vx = Math.cos(away) * stats.fleeSpeed * hop;
    c.vy = Math.sin(away) * stats.fleeSpeed * hop;
    c.facing = away;
    c.state = 'flee';
  } else {
    c.stateTime -= dt;
    if (c.stateTime <= 0) { c.stateTime = range(world.rng, 1, 3.5); c.wanderAngle = range(world.rng, 0, 6.28); }
    const hop = Math.max(0, Math.sin(world.time * 5 + c.walkPhase));
    c.vx = Math.cos(c.wanderAngle) * stats.speed * hop * 0.6;
    c.vy = Math.sin(c.wanderAngle) * stats.speed * hop * 0.6;
    c.facing = c.wanderAngle;
    c.state = 'wander';
  }
}

/** Advance every creature one step; remove the long-dead, drop meat for the freshly dead. */
export function updateCreatures(world, dt) {
  for (const c of world.creatures) {
    if (c.dead) { c.deathTime += dt; continue; }
    c.hurtFlash = Math.max(0, c.hurtFlash - dt * 6);
    if (c.kind === 'thornback') updateThornback(c, world, dt);
    else if (c.kind === 'wisp') updateWisp(c, world, dt);
    else updateGlowhare(c, world, dt);
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.walkPhase += dt * (2 + Math.hypot(c.vx, c.vy) * 0.05);
    collide(c, world);
  }
  world.creatures = world.creatures.filter((c) => !(c.dead && c.deathTime > 1.2));
}

/** Damage a creature (spear/bare hands); knockback away from (fromX, fromY). Returns true if it died. */
export function damageCreature(world, c, amount, fromX, fromY) {
  if (c.dead) return false;
  c.hp -= amount;
  c.hurtFlash = 1;
  const d = Math.max(1, dist(c.x, c.y, fromX, fromY));
  const push = c.kind === 'wisp' ? 60 : 130;
  c.x += ((c.x - fromX) / d) * push * 0.12;
  c.y += ((c.y - fromY) / d) * push * 0.12;
  world.spawnBurst(c.x, c.y, c.kind === 'wisp' ? 'spark' : 'leaf', 7);
  if (c.hp <= 0) {
    c.dead = true;
    c.deathTime = 0;
    world.stats.kills += 1;
    const meat = CREATURE[c.kind].meat || 0;
    for (let i = 0; i < meat; i++) world.dropItem('meat', c.x + range(world.rng, -14, 14), c.y + range(world.rng, -14, 14));
    world.addFloater(c.x, c.y - 24, c.kind === 'glowhare' ? 'Glowhare down' : 'Beast felled', '#ffd98a');
    return true;
  }
  return false;
}
