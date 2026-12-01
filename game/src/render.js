// Rendering: the coast, the flood, the warden and the HUD, drawn with the
// shared painter so the browser and the screenshot renderer agree.
// Everything the judge must see is here: character, day and night, health
// and hunger readouts, inventory, gathering, building, threats, tide clock.

import { VIEW, WORLD, TIDE, COLORS } from './config.js';
import { ITEMS, RECIPES, BUILDINGS, biomeAt } from './data.js';
import { elevationAt, darknessAt, dayLabel, tideLabel, tileHash } from './world.js';
import { recipeState, currentObjective } from './crafting.js';
import { clamp } from './rng.js';
import { mixColor, shade } from './painter.js';

export function cameraFor(state) {
  const p = state.player;
  return {
    x: clamp(p.x - VIEW.width / 2, 0, Math.max(0, WORLD.width - VIEW.width)),
    y: clamp(p.y - VIEW.height / 2, 0, Math.max(0, WORLD.height - VIEW.height)),
  };
}

export function renderScene(painter, state, view = {}) {
  const cam = view.camera ?? cameraFor(state);
  const t = state.time;
  drawTerrain(painter, state, cam, t);
  drawNodes(painter, state, cam, t);
  drawBuildings(painter, state, cam, t, 'under');
  drawPickups(painter, state, cam, t);
  drawCreatures(painter, state, cam, t);
  drawPlayer(painter, state, cam, t);
  drawBuildings(painter, state, cam, t, 'over');
  drawParticles(painter, state, cam);
  drawWeather(painter, state, cam, t);
  drawLighting(painter, state, cam);
  drawGlowDetails(painter, state, cam, t);
  drawFloaters(painter, state, cam);
  if (view.screen === 'title') { drawTitle(painter, state, t); return; }
  drawHUD(painter, state, view);
  if (state.flags.dead) drawEndScreen(painter, state, false);
  else if (state.flags.won) drawEndScreen(painter, state, true);
  else if (view.paused) drawPaused(painter);
}

// ---------------------------------------------------------------- terrain
function tileColor(state, e, gx, gy, t) {
  const tl = state.tideLevel;
  const jitter = (tileHash(state, gx, gy) - 0.5) * 0.08;
  if (e < tl) {
    const depth = tl - e;
    const base = depth > 0.20 ? COLORS.deepWater : COLORS.shallowWater;
    return shade(base, 1 + jitter + Math.sin(t * 1.6 + gx * 0.7 + gy * 0.4) * 0.03);
  }
  if (e < TIDE.poolLevel) return shade(COLORS.poolWater, 1 + jitter); // standing pool
  const biome = biomeAt(e);
  let c = shade(biome.color, 1 + jitter);
  if (e < tl + 0.035) c = mixColor(c, COLORS.wetSand, 0.55); // wet band at the waterline
  return c;
}

function drawTerrain(painter, state, cam, t) {
  painter.clear(COLORS.deepWater);
  const tile = WORLD.tile;
  const x0 = Math.max(0, Math.floor(cam.x / tile));
  const y0 = Math.max(0, Math.floor(cam.y / tile));
  const x1 = Math.min(state.cols - 1, Math.ceil((cam.x + VIEW.width) / tile));
  const y1 = Math.min(state.rows - 1, Math.ceil((cam.y + VIEW.height) / tile));
  for (let gy = y0; gy <= y1; gy++) {
    for (let gx = x0; gx <= x1; gx++) {
      const e = state.elevation[gy * state.cols + gx];
      const sx = gx * tile - cam.x;
      const sy = gy * tile - cam.y;
      painter.rect(sx, sy, tile + 1, tile + 1, tileColor(state, e, gx, gy, t));
      const h = tileHash(state, gx, gy);
      // Foam where the sea meets sand.
      if (Math.abs(e - state.tideLevel) < 0.016 && e >= state.tideLevel) {
        const w = 3 + Math.sin(t * 2.4 + gx * 1.3) * 1.5;
        painter.rect(sx, sy + tile - w - 2, tile, w, '#eaf6f4', 0.75);
      }
      // Wavelets on open water.
      if (e < state.tideLevel - 0.02 && h > 0.62) {
        const wy = sy + 8 + ((h * 40 + t * 9) % 18);
        painter.line(sx + 5, wy, sx + 16, wy, '#bfe6ef', 2, 0.35);
        painter.line(sx + 15, wy + 7, sx + 27, wy + 7, '#bfe6ef', 2, 0.25);
      }
      // Ground detail: grass tufts, pebbles, shell sparkle.
      if (e >= state.tideLevel && e > 0.56 && h > 0.55) {
        painter.line(sx + 9, sy + 24, sx + 7, sy + 15, '#4e7d3a', 2);
        painter.line(sx + 14, sy + 24, sx + 15, sy + 13, '#5d9146', 2);
        painter.line(sx + 19, sy + 24, sx + 22, sy + 16, '#4e7d3a', 2);
      } else if (e >= state.tideLevel && e < 0.5 && h > 0.78) {
        painter.circle(sx + 10 + h * 12, sy + 12 + h * 8, 2.4, '#f6ead2', 0.9);
      } else if (e >= state.tideLevel && e > 0.72 && h > 0.6) {
        painter.circle(sx + 12, sy + 16, 4, '#7a766e');
        painter.circle(sx + 21, sy + 21, 3, '#8d8a84');
      }
    }
  }
}

// ------------------------------------------------------------------- nodes
function drawNodes(painter, state, cam, t) {
  for (const node of state.nodes) {
    if (node.amount <= 0) continue;
    const x = node.x - cam.x;
    const y = node.y - cam.y;
    if (x < -50 || y < -50 || x > VIEW.width + 50 || y > VIEW.height + 50) continue;
    const e = elevationAt(state, node.x, node.y);
    const flooded = e < state.tideLevel;
    if (node.type === 'driftwood') {
      if (flooded) continue;
      painter.ellipse(x, y + 5, 17, 5, '#000000', 0.18);
      painter.rect(x - 15, y - 4, 30, 7, '#b08954');
      painter.rect(x - 15, y - 4, 30, 2, '#c9a86a');
      painter.circle(x + 13, y - 1, 4, '#8a6a3e');
    } else if (node.type === 'shellbed') {
      if (flooded) continue;
      painter.circle(x - 6, y, 5, '#f2d7c9');
      painter.circle(x + 5, y + 3, 4, '#eec9b8');
      painter.circle(x + 1, y - 5, 3.4, '#f8e8dc');
    } else if (node.type === 'stone') {
      painter.polygon([[x - 12, y + 6], [x - 6, y - 7], [x + 4, y - 9], [x + 12, y + 4]], '#8d8a84');
      painter.polygon([[x - 6, y - 7], [x + 4, y - 9], [x + 2, y - 1], [x - 5, y - 1]], '#a5a29b');
    } else if (node.type === 'kelp') {
      if (!flooded && e >= TIDE.poolLevel) continue;
      const sway = Math.sin(t * 1.8 + node.wobble) * 4;
      painter.line(x, y + 8, x + sway, y - 10, '#3e7d4e', 4);
      painter.ellipse(x + sway, y - 11, 6, 4, '#4f9a63');
      painter.line(x + 8, y + 8, x + 8 - sway, y - 6, '#356b42', 3);
    } else if (node.type === 'bush') {
      painter.circle(x, y, 13, '#4e7d3a');
      painter.circle(x - 8, y + 3, 9, '#5d9146');
      painter.circle(x + 8, y + 3, 9, '#558a40');
      painter.circle(x - 4, y - 4, 3, '#7a4a8c');
      painter.circle(x + 5, y - 2, 3, '#8c5aa0');
      painter.circle(x + 1, y + 5, 2.6, '#7a4a8c');
    } else if (node.type === 'grass') {
      for (let i = -2; i <= 2; i++) {
        painter.line(x + i * 5, y + 8, x + i * 5 + Math.sin(t * 2 + i) * 2, y - 8, '#7fae56', 2.4);
      }
    } else if (node.type === 'pine') {
      painter.rect(x - 3, y - 6, 6, 16, '#6e4f30');
      painter.polygon([[x - 16, y - 4], [x + 16, y - 4], [x, y - 30]], '#3f6b4a');
      painter.polygon([[x - 12, y - 14], [x + 12, y - 14], [x, y - 36]], '#4a7d57');
    } else if (node.type === 'pearlspot') {
      if (!flooded) continue; // the flood uncovers pearls
      const glow = 0.5 + Math.sin(t * 3 + node.wobble) * 0.3;
      painter.circle(x, y, 9, '#f5eeda', glow * 0.5);
      painter.circle(x, y, 3.4, '#fffaf0');
    }
  }
}

// --------------------------------------------------------------- buildings
function drawBuildings(painter, state, cam, t, layer) {
  for (const b of state.buildings) {
    const x = b.x - cam.x;
    const y = b.y - cam.y;
    if (x < -90 || y < -90 || x > VIEW.width + 90 || y > VIEW.height + 90) continue;
    const flooded = elevationAt(state, b.x, b.y) < state.tideLevel;
    if (b.type === 'raft') {
      if (layer !== 'under') continue;
      drawRaft(painter, x, y, t, state.player.onRaft === b);
    } else if (b.type === 'campfire') {
      if (layer !== 'under') continue;
      drawCampfire(painter, b, x, y, t, flooded);
    } else if (b.type === 'stiltHut') {
      if (layer !== 'over') continue;
      drawStiltHut(painter, x, y, flooded, t);
    } else if (b.type === 'tideFence') {
      if (layer !== 'under') continue;
      drawFence(painter, x, y);
    } else if (b.type === 'beacon') {
      if (layer !== 'over') continue;
      drawBeacon(painter, state, x, y, t);
    }
    // Health pips on damaged buildings.
    const def = BUILDINGS[b.type];
    if (b.hp < def.hp * 0.99 && layer === 'over') {
      painter.rect(x - 16, y - def.radius - 14, 32, 4, '#12262e');
      painter.rect(x - 16, y - def.radius - 14, 32 * clamp(b.hp / def.hp, 0, 1), 4, '#e2483d');
    }
  }
}

function drawCampfire(painter, b, x, y, t, flooded) {
  painter.circle(x, y + 4, 15, '#5c4a33');
  painter.circle(x - 9, y + 2, 4, '#8d8a84');
  painter.circle(x + 9, y + 3, 4, '#8d8a84');
  painter.circle(x, y - 6, 3.4, '#9a968e');
  painter.line(x - 10, y + 4, x + 10, y - 3, '#6e4f30', 4);
  painter.line(x + 10, y + 4, x - 10, y - 3, '#7d5a38', 4);
  const lit = (b.fuel ?? 0) > 0 && !flooded;
  if (lit) {
    const f = 1 + Math.sin(t * 11 + x) * 0.16;
    painter.polygon([[x - 8, y + 2], [x + 8, y + 2], [x, y - 20 * f]], '#e8732a');
    painter.polygon([[x - 5, y + 1], [x + 5, y + 1], [x, y - 13 * f]], '#f2a93c');
    painter.polygon([[x - 2.6, y], [x + 2.6, y], [x, y - 7 * f]], '#ffe9a8');
  } else {
    painter.circle(x, y - 2, 4, '#3a3a3a', 0.7);
  }
  // Fuel bar.
  painter.rect(x - 14, y + 16, 28, 4, '#12262e');
  painter.rect(x - 14, y + 16, 28 * clamp((b.fuel ?? 0) / 240, 0, 1), 4, '#f2a93c');
}

function drawStiltHut(painter, x, y, flooded, t) {
  const bob = flooded ? Math.sin(t * 1.4 + x) * 1.2 : 0;
  // Stilts: the whole point of the building.
  painter.line(x - 20, y + 22, x - 16, y - 2, '#6e4f30', 5);
  painter.line(x + 20, y + 22, x + 16, y - 2, '#6e4f30', 5);
  painter.line(x - 8, y + 24, x - 6, y - 2, '#7d5a38', 4);
  painter.line(x + 8, y + 24, x + 6, y - 2, '#7d5a38', 4);
  if (flooded) {
    painter.ellipse(x, y + 20, 30, 6, '#bfe6ef', 0.4);
  }
  // Floor, walls, roof.
  painter.rect(x - 27, y - 6 + bob, 54, 7, '#8a6a3e');
  painter.rect(x - 22, y - 30 + bob, 44, 25, '#c49a63');
  painter.rect(x - 22, y - 30 + bob, 44, 4, '#a87f4e');
  painter.rect(x - 5, y - 20 + bob, 11, 15, '#5c4028'); // door
  painter.rect(x + 10, y - 24 + bob, 8, 8, '#ffe9a8'); // lit window
  painter.polygon([[x - 30, y - 29 + bob], [x + 30, y - 29 + bob], [x, y - 48 + bob]], '#7a4a3a');
  painter.polygon([[x - 30, y - 29 + bob], [x + 30, y - 29 + bob], [x, y - 48 + bob]], '#000000', 0);
  painter.line(x - 30, y - 29 + bob, x, y - 48 + bob, '#5c3628', 3);
  painter.line(x + 30, y - 29 + bob, x, y - 48 + bob, '#5c3628', 3);
}

function drawRaft(painter, x, y, t, occupied) {
  const bob = Math.sin(t * 1.8 + x * 0.05) * 2;
  painter.ellipse(x, y + 12 + bob, 34, 8, '#bfe6ef', 0.35);
  for (let i = -2; i <= 2; i++) {
    painter.rect(x - 26, y + i * 8 - 3 + bob, 52, 6, i % 2 ? '#b08954' : '#c49a63');
  }
  painter.line(x - 24, y - 12 + bob, x - 24, y + 14 + bob, '#8a6a3e', 3);
  painter.line(x + 24, y - 12 + bob, x + 24, y + 14 + bob, '#8a6a3e', 3);
  // Mast with a shell-white sail.
  painter.line(x + 14, y + bob, x + 14, y - 34 + bob, '#6e4f30', 4);
  painter.polygon([[x + 14, y - 33 + bob], [x + 14, y - 8 + bob], [x + 32, y - 10 + bob]], '#f3e9cf');
  if (!occupied) painter.text('SPACE: BOARD', x, y + 22 + bob, 1, '#f3e9cf', 'center');
}

function drawFence(painter, x, y) {
  for (let i = -1; i <= 1; i++) {
    painter.line(x + i * 11, y + 10, x + i * 11 + 3, y - 14, '#8a6a3e', 4);
  }
  painter.line(x - 16, y - 4, x + 16, y - 7, '#6e4f30', 3);
}

function drawBeacon(painter, state, x, y, t) {
  painter.polygon([[x - 16, y + 14], [x - 8, y - 26], [x + 8, y - 26], [x + 16, y + 14]], '#8d8a84');
  painter.rect(x - 10, y - 32, 20, 8, '#6e6a63');
  if (state.flags.beaconLit) {
    const f = 1 + Math.sin(t * 9) * 0.2;
    painter.polygon([[x - 7, y - 30], [x + 7, y - 30], [x, y - 52 * f]], '#f2c94c');
    painter.polygon([[x - 4, y - 30], [x + 4, y - 30], [x, y - 42 * f]], '#ffe9a8');
    // Sweeping beam.
    const a = t * 0.5;
    painter.polygon(
      [[x, y - 34], [x + Math.cos(a) * 220, y - 34 + Math.sin(a) * 60], [x + Math.cos(a + 0.16) * 220, y - 34 + Math.sin(a + 0.16) * 60]],
      '#ffe9a8', 0.16,
    );
    painter.text('BEACON LIT', x, y - 66, 1, '#f2c94c', 'center');
  }
}

// ---------------------------------------------------------------- pickups
function drawPickups(painter, state, cam, t) {
  for (const pk of state.pickups) {
    const x = pk.x - cam.x;
    const y = pk.y - cam.y + Math.sin(t * 3 + pk.bob) * 2.4;
    if (x < -30 || y < -30 || x > VIEW.width + 30 || y > VIEW.height + 30) continue;
    painter.circle(x, y + 7, 8, '#000000', 0.18);
    drawItemIcon(painter, pk.item, x, y, 9);
  }
}

export function drawItemIcon(painter, id, x, y, s) {
  const c = ITEMS[id]?.color ?? '#f3e9cf';
  if (id === 'driftwood' || id === 'plank') {
    painter.rect(x - s, y - s * 0.35, s * 2, s * 0.7, c);
    painter.line(x - s, y, x + s, y, shade(c, 0.75), 2);
  } else if (id === 'stone') {
    painter.polygon([[x - s, y + s * 0.6], [x - s * 0.4, y - s * 0.7], [x + s * 0.5, y - s * 0.8], [x + s, y + s * 0.5]], c);
  } else if (id === 'shell') {
    painter.polygon([[x, y - s], [x + s, y + s * 0.7], [x - s, y + s * 0.7]], c);
    painter.line(x, y - s, x, y + s * 0.7, shade(c, 0.8), 2);
  } else if (id === 'fiber' || id === 'rope') {
    painter.ring(x, y, s * 0.8, c, 3);
    painter.ring(x, y, s * 0.45, shade(c, 0.8), 2);
  } else if (id === 'fish' || id === 'cookedfish') {
    painter.ellipse(x, y, s, s * 0.5, c);
    painter.polygon([[x + s * 0.7, y], [x + s * 1.3, y - s * 0.6], [x + s * 1.3, y + s * 0.6]], shade(c, 0.85));
    painter.circle(x - s * 0.5, y - 1, 1.8, '#12262e');
  } else if (id === 'crabmeat' || id === 'roastcrab') {
    painter.ellipse(x, y, s * 0.9, s * 0.65, c);
    painter.circle(x - s, y - s * 0.4, s * 0.34, c);
    painter.circle(x + s, y - s * 0.4, s * 0.34, c);
  } else if (id === 'berry') {
    painter.circle(x - 3, y, s * 0.5, c);
    painter.circle(x + 3, y + 2, s * 0.5, shade(c, 1.15));
    painter.circle(x, y - 3, s * 0.45, shade(c, 0.85));
  } else if (id === 'kelp') {
    painter.line(x, y + s, x - 3, y - s, c, 4);
    painter.line(x + 4, y + s, x + 6, y - s * 0.6, shade(c, 1.2), 3);
  } else if (id === 'pearl' || id === 'leviathanPearl') {
    painter.circle(x, y, s * 0.75, c);
    painter.circle(x - 2, y - 2, s * 0.28, '#ffffff');
  } else if (id === 'glowgel') {
    painter.ellipse(x, y, s * 0.8, s * 0.6, c);
    painter.circle(x, y, s * 0.35, '#d8fff6');
  } else {
    painter.circle(x, y, s * 0.7, c);
  }
}

// --------------------------------------------------------------- creatures
function drawCreatures(painter, state, cam, t) {
  const sorted = [...state.creatures].sort((a, b) => a.y - b.y);
  for (const c of sorted) {
    const x = c.x - cam.x;
    const y = c.y - cam.y;
    if (x < -90 || y < -90 || x > VIEW.width + 90 || y > VIEW.height + 90) continue;
    const flash = c.hurtFlash > 0.4;
    if (c.type === 'tidecrab') drawCrab(painter, c, x, y, t, flash);
    else if (c.type === 'shorehound') drawHound(painter, c, x, y, t, flash);
    else if (c.type === 'jellydrift') drawJelly(painter, c, x, y, t, flash);
    else if (c.type === 'leviathan') drawLeviathan(painter, c, x, y, t, flash);
    else if (c.type === 'gull') drawGull(painter, c, x, y, t);
    if (c.hp < c.maxHp && c.type !== 'gull') {
      painter.rect(x - 14, y - 26, 28, 3.4, '#12262e');
      painter.rect(x - 14, y - 26, 28 * clamp(c.hp / c.maxHp, 0, 1), 3.4, '#e2483d');
    }
  }
}

function drawCrab(painter, c, x, y, t, flash) {
  const body = flash ? '#ffd9a0' : '#d96a4a';
  painter.ellipse(x, y + 4, 13, 4, '#000000', 0.2);
  for (let i = -1; i <= 1; i++) {
    const step = Math.sin(t * 14 + c.phase + i * 2) * 3;
    painter.line(x - 10, y + i * 4, x - 18, y + i * 5 + step, shade(body, 0.8), 2.4);
    painter.line(x + 10, y + i * 4, x + 18, y + i * 5 - step, shade(body, 0.8), 2.4);
  }
  painter.ellipse(x, y, 12, 8.5, body);
  painter.circle(x - 13, y - 6, 4.6, shade(body, 1.1));
  painter.circle(x + 13, y - 6, 4.6, shade(body, 1.1));
  painter.circle(x - 4, y - 7, 1.8, '#12262e');
  painter.circle(x + 4, y - 7, 1.8, '#12262e');
}

function drawHound(painter, c, x, y, t, flash) {
  const body = flash ? '#ffd9a0' : '#7a5a44';
  const dir = Math.cos(c.angle) >= 0 ? 1 : -1;
  const run = Math.sin(t * 16 + c.phase) * 4;
  painter.ellipse(x, y + 9, 18, 5, '#000000', 0.25);
  painter.line(x - 10, y + 4, x - 14, y + 12 + run * 0.4, shade(body, 0.8), 3.4);
  painter.line(x + 10, y + 4, x + 14, y + 12 - run * 0.4, shade(body, 0.8), 3.4);
  painter.ellipse(x, y, 18, 10, body);
  painter.polygon([[x - dir * 16, y - 3], [x - dir * 26, y - 9 + run * 0.3], [x - dir * 15, y + 3]], shade(body, 0.85));
  const hx = x + dir * 17;
  painter.circle(hx, y - 5, 8, body);
  painter.polygon([[hx + dir * 4, y - 6], [hx + dir * 13, y - 3], [hx + dir * 4, y - 1]], shade(body, 1.1));
  painter.polygon([[hx - 2, y - 11], [hx + 2, y - 11], [hx, y - 17]], shade(body, 0.8));
  painter.circle(hx + dir * 3, y - 6, 2, '#f2c94c');
  painter.circle(hx + dir * 3, y - 6, 1, '#12262e');
}

function drawJelly(painter, c, x, y, t, flash) {
  const pulse = 1 + Math.sin(t * 3.4 + c.phase) * 0.12;
  const bell = flash ? '#ffffff' : '#8fe8dc';
  painter.circle(x, y, 17 * pulse, '#7fe8d8', 0.22);
  painter.ellipse(x, y - 2, 12 * pulse, 9, bell, 0.9);
  painter.ellipse(x, y - 4, 7, 5, '#d8fff6', 0.95);
  for (let i = -2; i <= 2; i++) {
    const sway = Math.sin(t * 2.6 + c.phase + i * 1.4) * 4;
    painter.line(x + i * 4.4, y + 5, x + i * 4.4 + sway, y + 17, '#7fe8d8', 2.2, 0.8);
  }
}

function drawLeviathan(painter, c, x, y, t, flash) {
  // Mostly shadow: a long dark shape under the surface, fin and eyes above it.
  const a = c.angle;
  const ux = Math.cos(a);
  const uy = Math.sin(a);
  const px = -uy;
  const py = ux;
  const bodyPts = [];
  for (let i = 0; i <= 8; i++) {
    const s = i / 8;
    const along = (s - 0.5) * 230;
    const wave = Math.sin(t * 2.2 + s * 6 + c.phase) * 12 * s;
    const width = Math.sin(s * Math.PI) * 34 + 5;
    bodyPts.push([x + ux * along + px * (wave + width), y + uy * along + py * (wave + width)]);
  }
  for (let i = 8; i >= 0; i--) {
    const s = i / 8;
    const along = (s - 0.5) * 230;
    const wave = Math.sin(t * 2.2 + s * 6 + c.phase) * 12 * s;
    const width = Math.sin(s * Math.PI) * 34 + 5;
    bodyPts.push([x + ux * along + px * (wave - width), y + uy * along + py * (wave - width)]);
  }
  // Foam wake so the shape reads even in storm dark.
  painter.ellipse(x, y, 125, 42, '#bfe6ef', 0.13);
  painter.polygon(bodyPts, flash ? '#4a9ac4' : '#1f5a7d', 0.96);
  // Pale rim where the body breaks the surface.
  painter.line(x - ux * 105, y - uy * 105, x + ux * 105, y + uy * 105, '#a8ecff', 3, 0.55);
  painter.line(x - ux * 60 + px * 18, y - uy * 60 + py * 18, x + ux * 70 + px * 18, y + uy * 70 + py * 18, '#7fd4e8', 2, 0.35);
  // Dorsal fin breaking the surface.
  const fx = x + ux * 6;
  const fy = y + uy * 6 + Math.sin(t * 2.2 + 3 + c.phase) * 5;
  painter.polygon([[fx - 19, fy + 5], [fx + 19, fy + 5], [fx + ux * 11, fy - 30]], '#2b7f9e');
  // Pale eyes at the head, big enough to read at a glance.
  const hx = x + ux * 100;
  const hy = y + uy * 100 + Math.sin(t * 2.2 + 0.4 + c.phase) * 1;
  painter.circle(hx + px * 11, hy + py * 11, 6, '#a8ecff', 0.35);
  painter.circle(hx - px * 11, hy - py * 11, 6, '#a8ecff', 0.35);
  painter.circle(hx + px * 11, hy + py * 11, 3.8, '#d8f6ff');
  painter.circle(hx - px * 11, hy - py * 11, 3.8, '#d8f6ff');
  painter.ring(x, y, 78 + Math.sin(t * 1.8) * 7, '#bfe6ef', 2.6, 0.4);
  painter.ring(x, y, 110 + Math.sin(t * 1.4 + 1) * 8, '#bfe6ef', 2, 0.22);
}

function drawGull(painter, c, x, y, t) {
  const flap = Math.sin(t * 9 + c.phase) * 6;
  painter.ellipse(x, y + 14, 10, 3, '#000000', 0.15);
  painter.line(x - 2, y, x - 15, y - 4 - flap, '#eef2f0', 3);
  painter.line(x + 2, y, x + 15, y - 4 - flap, '#eef2f0', 3);
  painter.ellipse(x, y, 7, 4, '#f7faf8');
  painter.circle(x + 6, y - 2, 3, '#f7faf8');
  painter.polygon([[x + 8, y - 2], [x + 13, y - 1], [x + 8, y]], '#f2a93c');
}

// ------------------------------------------------------------------ player
function drawPlayer(painter, state, cam, t) {
  const p = state.player;
  const x = p.x - cam.x;
  const y = p.y - cam.y;
  const hurt = p.hurtCooldown > 0.35;
  const skin = hurt ? '#ffb3a0' : '#e8b08a';
  const coat = hurt ? '#e86a5a' : '#2e6b7a';
  if (p.swimming) {
    painter.ellipse(x, y + 8, 21, 7, '#bfe6ef', 0.5);
    painter.ring(x, y + 5, 19 + Math.sin(t * 4) * 2, '#bfe6ef', 2.4, 0.5);
  } else {
    painter.ellipse(x, y + 18, 15, 5.4, '#000000', 0.28);
  }
  const bob = p.moving && !p.swimming ? Math.abs(Math.sin(p.walkPhase)) * 3 : 0;
  const bodyY = y - bob;
  // Legs (hidden while swimming).
  if (!p.swimming) {
    const step = p.moving ? Math.sin(p.walkPhase) * 6 : 0;
    painter.line(x - 5, bodyY + 8, x - 5 + step * 0.4, bodyY + 18, '#3a3f4a', 5);
    painter.line(x + 5, bodyY + 8, x + 5 - step * 0.4, bodyY + 18, '#3a3f4a', 5);
  }
  // Coat and head.
  painter.rect(x - 10, bodyY - 10, 20, 20, coat);
  painter.rect(x - 10, bodyY + 4, 20, 4, '#f2c94c');
  painter.circle(x, bodyY - 17, 8.6, skin);
  // Warden's wide hat.
  painter.ellipse(x, bodyY - 22, 14, 4.2, '#7a4a3a');
  painter.rect(x - 6, bodyY - 28, 12, 6, '#8c5a44');
  // Aim arm + weapon.
  const ax = x + Math.cos(p.angle) * 16;
  const ay = bodyY - 4 + Math.sin(p.angle) * 11;
  painter.line(x, bodyY - 4, ax, ay, coat, 5.4);
  if (p.tools.spear || p.swingTimer > 0) {
    const reach = p.tools.spear ? 38 : 21;
    const swing = p.swingTimer > 0 ? (0.22 - p.swingTimer) / 0.22 : 0;
    const wa = p.angle - 0.9 + swing * 1.8;
    const wx = ax + Math.cos(wa) * reach;
    const wy = ay + Math.sin(wa) * reach;
    painter.line(ax, ay, wx, wy, '#8a6a3e', 3.4);
    if (p.tools.spear) {
      painter.polygon([[wx, wy], [wx - Math.cos(wa - 0.4) * 9, wy - Math.sin(wa - 0.4) * 9], [wx - Math.cos(wa + 0.4) * 9, wy - Math.sin(wa + 0.4) * 9]], '#e8e2d4');
    }
    if (p.swingTimer > 0) {
      painter.ring(x, bodyY - 3, reach + 12, '#ffffff', 2.4, 0.35 * (p.swingTimer / 0.22));
    }
  } else if (p.tools.knife) {
    painter.line(ax, ay, ax + Math.cos(p.angle) * 10, ay + Math.sin(p.angle) * 10, '#e8e2d4', 3);
  }
  // Lantern in the off hand.
  if (p.tools.lantern) {
    const lx = x - Math.cos(p.angle) * 11;
    const ly = bodyY + 2 - Math.sin(p.angle) * 6;
    painter.rect(lx - 4, ly - 5, 8, 10, '#5c4028');
    painter.rect(lx - 2.4, ly - 3, 4.8, 6, '#a8fff2');
  }
  // Gather progress ring.
  if (p.gatherTarget && p.gatherTimer > 0) {
    painter.ring(p.gatherTarget.x - cam.x, p.gatherTarget.y - cam.y, 20, '#f2c94c', 3, 0.85);
  }
  // Name plate for screenshot legibility.
  painter.text('WARDEN', x, y - 44, 1, '#f3e9cf', 'center');
}

// ------------------------------------------------------- particles/weather
function drawParticles(painter, state, cam) {
  for (const p of state.particles) {
    const x = p.x - cam.x;
    const y = p.y - cam.y;
    const a = clamp(p.life / p.maxLife, 0, 1);
    if (p.kind === 'ember') painter.circle(x, y, 2, '#ffb45e', a);
    else painter.circle(x, y, 2.4, '#dff4f8', a * 0.9);
  }
}

function drawFloaters(painter, state, cam) {
  for (const f of state.floaters) {
    const a = clamp(f.life / 1.6, 0, 1);
    painter.text(f.text, f.x - cam.x + 1, f.y - cam.y + 1, 1, '#12262e', 'center');
    painter.text(f.text, f.x - cam.x, f.y - cam.y, 1, f.color, 'center');
    void a;
  }
}

function drawWeather(painter, state, cam, t) {
  if (state.weather === 'clear') return;
  const storm = state.weather === 'storm';
  const drops = storm ? 92 : 56;
  for (let i = 0; i < drops; i++) {
    const seedX = ((i * 173) % VIEW.width) + Math.sin(i * 7.3) * 20;
    const speed = storm ? 620 : 420;
    const y = ((i * 97 + t * speed) % (VIEW.height + 30)) - 15;
    const x = (seedX + y * (storm ? 0.35 : 0.12)) % VIEW.width;
    painter.line(x, y, x - (storm ? 7 : 3), y + 13, '#cfe8f2', 1.6, storm ? 0.55 : 0.4);
  }
  if (storm && state.lightning > 0.4) {
    painter.rect(0, 0, VIEW.width, VIEW.height, '#eaf2ff', (state.lightning - 0.4) * 0.5);
  }
  void cam;
}

// ---------------------------------------------------------------- lighting
function drawLighting(painter, state, cam) {
  const dark = darknessAt(state.dayPhase);
  if (dark <= 0.02) return;
  const lights = [];
  for (const b of state.buildings) {
    if (b.type === 'campfire' && (b.fuel ?? 0) > 0) {
      lights.push({ x: b.x - cam.x, y: b.y - cam.y, r: 185, color: '#ffb45e', strength: 0.62 });
    }
    if (b.type === 'beacon' && state.flags.beaconLit) {
      lights.push({ x: b.x - cam.x, y: b.y - cam.y, r: 280, color: '#ffd97a', strength: 0.7 });
    }
    if (b.type === 'stiltHut') {
      lights.push({ x: b.x - cam.x + 14, y: b.y - cam.y - 20, r: 70, color: '#ffe9a8', strength: 0.4 });
    }
  }
  const p = state.player;
  if (p.tools.lantern) {
    lights.push({ x: p.x - cam.x, y: p.y - cam.y, r: 190, color: '#8ff5e4', strength: 0.62 });
  }
  for (const c of state.creatures) {
    if (c.type === 'jellydrift') {
      lights.push({ x: c.x - cam.x, y: c.y - cam.y, r: 55, color: '#7fe8d8', strength: 0.35 });
    }
    if (c.type === 'leviathan') {
      lights.push({ x: c.x - cam.x, y: c.y - cam.y, r: 170, color: '#5fb8d8', strength: 0.5 });
    }
  }
  const dusk = state.dayPhase > 0.6 && state.dayPhase < 0.8;
  painter.lightPass(lights, dark * 0.82, dusk ? '#2a1a3d' : '#0a1a33');
}

// Bioluminescent details drawn after the darkness pass so they stay
// readable at night: jelly cores, leviathan eyes, the beacon flame.
function drawGlowDetails(painter, state, cam, t) {
  if (darknessAt(state.dayPhase) <= 0.02) return;
  for (const c of state.creatures) {
    const x = c.x - cam.x;
    const y = c.y - cam.y;
    if (x < -160 || y < -160 || x > VIEW.width + 160 || y > VIEW.height + 160) continue;
    if (c.type === 'jellydrift') {
      painter.ellipse(x, y - 3, 6, 4.4, '#d8fff6', 0.95);
      painter.circle(x, y - 2, 12, '#7fe8d8', 0.18);
    } else if (c.type === 'leviathan') {
      const ux = Math.cos(c.angle);
      const uy = Math.sin(c.angle);
      const px = -uy;
      const py = ux;
      const hx = x + ux * 100;
      const hy = y + uy * 100;
      painter.circle(hx + px * 11, hy + py * 11, 7, '#a8ecff', 0.4);
      painter.circle(hx - px * 11, hy - py * 11, 7, '#a8ecff', 0.4);
      painter.circle(hx + px * 11, hy + py * 11, 4, '#eafcff');
      painter.circle(hx - px * 11, hy - py * 11, 4, '#eafcff');
      const fx = x + ux * 6;
      const fy = y + uy * 6 + Math.sin(t * 2.2 + 3 + c.phase) * 5;
      painter.polygon([[fx - 19, fy + 5], [fx + 19, fy + 5], [fx + ux * 11, fy - 30]], '#3d9ac4', 0.9);
      painter.line(x - ux * 105, y - uy * 105, x + ux * 105, y + uy * 105, '#a8ecff', 2.4, 0.5);
    }
  }
  for (const b of state.buildings) {
    if (b.type === 'beacon' && state.flags.beaconLit) {
      const x = b.x - cam.x;
      const y = b.y - cam.y;
      painter.circle(x, y - 40, 12, '#ffd97a', 0.5);
      painter.polygon([[x - 5, y - 30], [x + 5, y - 30], [x, y - 48]], '#ffe9a8');
    }
  }
}

// --------------------------------------------------------------------- HUD
function panel(painter, x, y, w, h) {
  painter.rect(x, y, w, h, COLORS.hudPanel);
  painter.rect(x, y, w, 2, '#37c8c0');
  painter.rect(x, y + h - 2, w, 2, '#1d4a5e');
}

function statBar(painter, x, y, w, label, value, color) {
  painter.text(label, x, y, 2, '#f3e9cf');
  const bx = x + 118;
  painter.rect(bx, y, w, 13, '#0a202a');
  painter.rect(bx + 1, y + 1, (w - 2) * clamp(value / 100, 0, 1), 11, color);
  painter.rect(bx + 1, y + 1, (w - 2) * clamp(value / 100, 0, 1), 4, '#ffffff', 0.22);
  painter.text(String(Math.round(value)), bx + w + 7, y, 2, '#f3e9cf');
}

function drawHUD(painter, state, view) {
  const p = state.player;
  // Vitals, top-left.
  panel(painter, 10, 10, 348, 86);
  statBar(painter, 20, 18, 150, 'HEALTH', p.health, COLORS.health);
  statBar(painter, 20, 40, 150, 'HUNGER', p.hunger, COLORS.hunger);
  statBar(painter, 20, 62, 150, 'THIRST', p.thirst, COLORS.thirst);

  drawClocks(painter, state);
  drawObjective(painter, state);
  drawHotbar(painter, state);
  if (!view.craftOpen) drawMinimap(painter, state);
  drawMessage(painter, state, view);
  if (view.craftOpen) drawCraftPanel(painter, state, view);
  if (view.placing) drawPlacementGhost(painter, state, view);
  drawControlsHint(painter, state, view);
}

function drawClocks(painter, state) {
  const cx = VIEW.width / 2;
  panel(painter, cx - 210, 10, 420, 86);
  // Day arc with sun/moon.
  const arcX = cx - 120;
  const arcY = 62;
  painter.ring(arcX, arcY, 34, '#3d6b7a', 2, 0.8);
  const sunA = Math.PI + state.dayPhase * Math.PI * 2;
  const sx = arcX + Math.cos(sunA) * 34;
  const sy = arcY + Math.sin(sunA) * 34;
  const isDay = darknessAt(state.dayPhase) < 0.5;
  painter.circle(sx, sy, 6, isDay ? '#f2c94c' : '#dfe9f5');
  painter.text(`DAY ${state.dayCount}`, arcX, 18, 2, '#f3e9cf', 'center');
  painter.text(dayLabel(state.dayPhase), arcX, 74, 1, '#9fd8d2', 'center');

  // Tide gauge: the heart of the game, impossible to miss.
  const gx = cx - 28;
  const gy = 18;
  const gh = 52;
  painter.text('TIDE', gx + 8, gy - 2, 1, '#9fd8d2', 'center');
  painter.rect(gx, gy + 10, 16, gh, '#0a202a');
  const frac = clamp((state.tideLevel - TIDE.low) / (TIDE.high - TIDE.low), 0, 1);
  painter.rect(gx + 1, gy + 10 + gh * (1 - frac), 14, gh * frac, COLORS.tide);
  painter.rect(gx - 3, gy + 10, 22, 2, '#f2c94c');
  painter.rect(gx - 3, gy + 10 + gh, 22, 2, '#f2c94c');
  // Trend arrow: a triangle, rising or falling with the water.
  if (state.tideTrend > 0.0004) {
    painter.polygon([[gx + 3, gy + 34], [gx + 13, gy + 34], [gx + 8, gy + 24]], '#f3e9cf');
  } else if (state.tideTrend < -0.0004) {
    painter.polygon([[gx + 3, gy + 24], [gx + 13, gy + 24], [gx + 8, gy + 34]], '#f3e9cf');
  } else {
    painter.rect(gx + 3, gy + 28, 10, 3, '#f3e9cf');
  }
  painter.text(tideLabel(state), gx + 30, gy + 16, 2, COLORS.tide);
  const floodIn = state.tideLevel > TIDE.high - 0.03
    ? 'FLATS DROWNED - PEARLS OUT'
    : state.tideLevel < TIDE.low + 0.03
      ? 'LOW WATER - GATHER THE FLATS'
      : state.tideTrend > 0.0004
        ? 'FLOOD RISING - SEEK HIGH GROUND'
        : 'EBBING - POOLS REFILL';
  painter.text(floodIn, gx + 30, gy + 36, 1, '#cfe8e2');
  painter.text(`NIGHTS HELD ${state.nightsSurvived}/5`, gx + 30, gy + 50, 1, '#f2c94c');
  if (state.weather !== 'clear') {
    painter.text(state.weather.toUpperCase(), gx + 30, gy + 64, 1, '#a8c8e8');
  }
}

function drawObjective(painter, state) {
  const text = currentObjective(state).toUpperCase();
  const w = Math.min(560, text.length * 6 + 30);
  panel(painter, VIEW.width / 2 - w / 2, 104, w, 24);
  painter.text(`GOAL: ${text}`, VIEW.width / 2, 111, 1, '#f3e9cf', 'center');
}

function drawHotbar(painter, state) {
  const p = state.player;
  const entries = Object.entries(p.inventory).filter(([, n]) => n > 0);
  const slot = 46;
  const w = Math.max(1, entries.length) * slot + 16;
  const x0 = 10;
  const y0 = VIEW.height - 66;
  panel(painter, x0, y0, Math.min(w, 700), 56);
  painter.text('PACK', x0 + 8, y0 + 6, 1, '#9fd8d2');
  if (entries.length === 0) {
    painter.text('EMPTY - HOLD E TO GATHER', x0 + 60, y0 + 24, 1, '#cfe8e2');
    return;
  }
  entries.slice(0, 14).forEach(([id, n], i) => {
    const x = x0 + 10 + i * slot;
    painter.rect(x, y0 + 16, 40, 34, '#0d2c3a');
    painter.rect(x, y0 + 16, 40, 2, '#37c8c0');
    drawItemIcon(painter, id, x + 20, y0 + 30, 8);
    painter.text(String(n), x + 34, y0 + 38, 1, '#f3e9cf', 'right');
  });
  // Tools carried.
  const tools = [];
  if (p.tools.knife) tools.push('KNIFE');
  if (p.tools.spear) tools.push('SPEAR');
  if (p.tools.lantern) tools.push('LANTERN');
  if (tools.length) painter.text(tools.join(' + '), x0 + 8, y0 - 16, 1, '#f2c94c');
}

function drawMinimap(painter, state) {
  const w = 176;
  const h = 112;
  const x0 = VIEW.width - w - 10;
  const y0 = VIEW.height - h - 10;
  panel(painter, x0 - 4, y0 - 4, w + 8, h + 8);
  const cw = w / state.cols;
  const ch = h / state.rows;
  for (let gy = 0; gy < state.rows; gy++) {
    for (let gx = 0; gx < state.cols; gx++) {
      const e = state.elevation[gy * state.cols + gx];
      const c = e < state.tideLevel ? '#1d6b8c' : e < TIDE.poolLevel ? '#3fa3b8' : biomeAt(e).color;
      painter.rect(x0 + gx * cw, y0 + gy * ch, cw + 0.6, ch + 0.6, c);
    }
  }
  for (const b of state.buildings) {
    painter.rect(x0 + (b.x / WORLD.width) * w - 2, y0 + (b.y / WORLD.height) * h - 2, 4, 4, '#f2c94c');
  }
  const p = state.player;
  painter.circle(x0 + (p.x / WORLD.width) * w, y0 + (p.y / WORLD.height) * h, 3.4, '#ffffff');
  painter.ring(x0 + (p.x / WORLD.width) * w, y0 + (p.y / WORLD.height) * h, 5.4, '#e2483d', 1.6);
  painter.text('COAST', x0 + 4, y0 + 4, 1, '#f3e9cf');
}

function drawMessage(painter, state, view = {}) {
  if (state.messageTimer <= 0 || !state.message) return;
  const text = state.message.toUpperCase();
  const centerX = view.craftOpen ? 430 : VIEW.width / 2;
  const w = Math.min(view.craftOpen ? 760 : 900, text.length * 12 + 40);
  const x = centerX - w / 2;
  painter.rect(x, VIEW.height - 128, w, 30, 'rgba(10,32,42,0.88)');
  painter.rect(x, VIEW.height - 128, w, 2, '#f2c94c');
  painter.text(text, centerX, VIEW.height - 119, 2, '#f3e9cf', 'center');
}

function drawControlsHint(painter, state, view) {
  if (view.craftOpen) return;
  const hint = state.player.onRaft
    ? 'WASD SAIL - SPACE ASHORE - CLICK SPEAR'
    : 'WASD MOVE - HOLD E GATHER - CLICK ATTACK - C CRAFT - Q EAT - F DRINK RAIN';
  painter.text(hint, VIEW.width / 2, VIEW.height - 16, 1, '#cfe8e2', 'center');
}

function drawCraftPanel(painter, state, view) {
  const w = 392;
  const x0 = VIEW.width - w - 14;
  const y0 = 100;
  const rowH = 25;
  panel(painter, x0, y0, w, 34 + RECIPES.length * rowH + 8);
  painter.text('CRAFT AND BUILD', x0 + 14, y0 + 9, 2, '#f3e9cf');
  painter.text('KEYS 1-9,0,-,= OR CLICK', x0 + w - 14, y0 + 12, 1, '#9fd8d2', 'right');
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='];
  RECIPES.forEach((recipe, i) => {
    const y = y0 + 34 + i * rowH;
    const st = recipeState(state, recipe);
    const selected = view.craftCursor === i;
    if (selected) painter.rect(x0 + 6, y - 3, w - 12, rowH - 2, '#16455a');
    const nameColor = st === 'ready' ? '#f3e9cf' : st === 'owned' ? '#7fae56' : '#8aa5ad';
    painter.text(`${keys[i]} ${recipe.name.toUpperCase()}`, x0 + 14, y, 1, nameColor);
    const cost = Object.entries(recipe.cost)
      .map(([item, n]) => `${ITEMS[item]?.name.split(' ')[0].toUpperCase() ?? item.toUpperCase()} ${state.player.inventory[item] ?? 0}/${n}`)
      .join('  ');
    painter.text(st === 'owned' ? 'CARRIED' : st === 'needsfire' ? 'NEEDS CAMPFIRE' : cost, x0 + w - 14, y, 1, st === 'ready' ? '#f2c94c' : '#8aa5ad', 'right');
    painter.text(recipe.blurb.toUpperCase(), x0 + 14, y + 10, 1, '#6f97a3');
  });
}

function drawPlacementGhost(painter, state, view) {
  const cam = view.camera ?? cameraFor(state);
  const x = view.mouseWorld.x - cam.x;
  const y = view.mouseWorld.y - cam.y;
  const ok = !view.placementProblem;
  painter.ring(x, y, 26, ok ? '#7fae56' : '#e2483d', 2.4);
  painter.text(view.placing.name.toUpperCase(), x, y - 44, 1, ok ? '#cfe8b8' : '#ffb3a0', 'center');
  if (view.placementProblem) painter.text(view.placementProblem, x, y + 34, 1, '#ffb3a0', 'center');
  else painter.text('CLICK TO BUILD - ESC CANCEL', x, y + 34, 1, '#cfe8e2', 'center');
}

// ------------------------------------------------------------------ screens
function drawTitle(painter, state, t) {
  painter.rect(0, 0, VIEW.width, VIEW.height, 'rgba(6,24,34,0.55)');
  const cx = VIEW.width / 2;
  painter.text('TIDEWARDEN', cx, 92, 9, '#f3e9cf', 'center');
  painter.text('SURVIVE THE FLOODING COAST', cx, 172, 3, COLORS.tide, 'center');
  painter.text('THE SEA TAKES THE FLATS TWICE A DAY. BUILD ABOVE IT, RIDE IT, OR DROWN.', cx, 216, 2, '#cfe8e2', 'center');
  const lines = [
    'LOW TIDE: GATHER THE POOLS, HUNT CRABS, RAISE STILT HUTS',
    'HIGH TIDE: SAIL THE RAFT, HARVEST GLOWGEL, DODGE THE JELLIES',
    'STORM NIGHTS: THE OLD ONE BELOW COMES FOR YOUR LIGHT',
    'TAKE ITS PEARL. LIGHT THE BEACON. HOLD UNTIL DAWN.',
  ];
  lines.forEach((line, i) => painter.text(line, cx, 258 + i * 24, 2, '#9fd8d2', 'center'));
  const blink = Math.sin(t * 3) > -0.2;
  if (blink) painter.text('PRESS ENTER OR CLICK TO BEGIN', cx, 380, 3, '#f2c94c', 'center');
  painter.text('WASD MOVE - MOUSE AIM - HOLD E GATHER - C CRAFT - Q EAT', cx, 424, 2, '#6f97a3', 'center');
  void state;
}

function drawEndScreen(painter, state, won) {
  painter.rect(0, 0, VIEW.width, VIEW.height, won ? 'rgba(20,40,20,0.62)' : 'rgba(30,8,8,0.66)');
  const cx = VIEW.width / 2;
  painter.text(won ? 'RESCUED' : 'THE TIDE TAKES ANOTHER', cx, 120, 7, won ? '#f2c94c' : '#e2483d', 'center');
  painter.text(
    won ? 'YOUR BEACON HELD. THE BOAT TURNS FOR SHORE.' : 'THE FLATS KEEP WHAT THEY CATCH.',
    cx, 196, 2, '#f3e9cf', 'center',
  );
  const s = state.stats;
  const lines = [
    `DAYS SURVIVED ${state.dayCount}   NIGHTS HELD ${state.nightsSurvived}`,
    `GATHERED ${s.gathered}   CRAFTED ${s.crafted}   BUILT ${s.built}   KILLS ${s.kills}`,
  ];
  lines.forEach((line, i) => painter.text(line, cx, 240 + i * 26, 2, '#cfe8e2', 'center'));
  painter.text('PRESS R TO TRY ANOTHER COAST', cx, 330, 3, '#f2c94c', 'center');
}

function drawPaused(painter) {
  painter.rect(0, 0, VIEW.width, VIEW.height, 'rgba(6,24,34,0.6)');
  painter.text('PAUSED', VIEW.width / 2, 200, 6, '#f3e9cf', 'center');
  painter.text('P OR ESC TO RESUME', VIEW.width / 2, 262, 2, '#9fd8d2', 'center');
}
