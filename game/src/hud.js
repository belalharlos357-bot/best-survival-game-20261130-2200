// The heads-up display and screens: survival bars, the day-night dial, the
// inventory hotbar, the craft panel, the minimap, toasts, and the title /
// pause / game-over / victory screens. Drawn in the same woodland palette
// as the world so the HUD reads as part of the game.

import { COLOURS, CYCLE, CYCLE_TOTAL, ITEMS, NIGHTS_TO_WIN, PLAYER, VIEW } from './config.js';
import { RECIPES, bestFood, costText, craftBlocker, countItem } from './crafting.js';
import { drawItemIcon } from './render.js';
import { nearFire, scoreOf } from './world.js';
import { clamp } from './rng.js';

const FONT = 'system-ui, sans-serif';

function panel(ctx, x, y, w, h, r = 10) {
  ctx.fillStyle = COLOURS.hudPanel;
  ctx.strokeStyle = COLOURS.hudEdge;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
  ctx.stroke();
}

function bar(ctx, x, y, w, frac, colour, label, value) {
  ctx.fillStyle = 'rgba(6,12,8,0.85)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, 17, 5);
  ctx.fill();
  const pulse = frac < 0.25 ? 0.75 + 0.25 * Math.sin(performance.now() / 140) : 1;
  ctx.fillStyle = colour;
  ctx.globalAlpha = pulse;
  if (frac > 0.01) {
    ctx.beginPath();
    ctx.roundRect(x + 1.5, y + 1.5, (w - 3) * clamp(frac, 0, 1), 14, 4);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(220,240,210,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, 17, 5);
  ctx.stroke();
  ctx.font = `bold 11.5px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillStyle = COLOURS.text;
  ctx.fillText(label, x + 7, y + 13);
  ctx.textAlign = 'right';
  ctx.fillText(String(Math.ceil(value)), x + w - 7, y + 13);
  ctx.textAlign = 'left';
}

function drawBars(ctx, world) {
  const p = world.player;
  panel(ctx, 14, 12, 262, 92);
  bar(ctx, 26, 24, 238, p.health / PLAYER.maxHealth, COLOURS.health, 'HEALTH', p.health);
  bar(ctx, 26, 47, 238, p.hunger / PLAYER.maxHunger, COLOURS.hunger, 'HUNGER', p.hunger);
  bar(ctx, 26, 70, 238, p.warmth / PLAYER.maxWarmth, COLOURS.warmth, 'WARMTH', p.warmth);
}

function phaseLabel(world) {
  const names = { dawn: 'Dawn', day: 'Daytime', dusk: 'Dusk', night: 'Night' };
  return names[world.phase] || world.phase;
}

function drawDial(ctx, world) {
  const cx = VIEW.width / 2;
  panel(ctx, cx - 150, 12, 300, 72);
  ctx.font = `bold 17px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = COLOURS.text;
  ctx.fillText(`Day ${world.day} · ${phaseLabel(world)}`, cx, 34);
  // Sun/moon track beneath the label.
  const trackR = 30;
  const trackY = 60;
  ctx.strokeStyle = 'rgba(220,240,210,0.3)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, trackY, trackR, Math.PI, 0);
  ctx.stroke();
  const isDay = world.phase === 'day' || world.phase === 'dawn';
  const bodyAngle = isDay
    ? Math.PI - ((world.cycleT % CYCLE_TOTAL) / (CYCLE.dawn + CYCLE.day)) * Math.PI
    : Math.PI - (((world.cycleT % CYCLE_TOTAL) - CYCLE.dawn - CYCLE.day) / (CYCLE.dusk + CYCLE.night)) * Math.PI;
  const bx = cx + Math.cos(bodyAngle) * trackR;
  const by = trackY - Math.sin(bodyAngle) * 15;
  if (isDay) {
    ctx.fillStyle = '#ffd95e';
    ctx.beginPath(); ctx.arc(bx, by, 6.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,217,94,0.35)';
    ctx.beginPath(); ctx.arc(bx, by, 11, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = '#dfe9f5';
    ctx.beginPath(); ctx.arc(bx, by, 5.8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = COLOURS.hudPanel;
    ctx.beginPath(); ctx.arc(bx + 2.8, by - 1.4, 4.8, 0, Math.PI * 2); ctx.fill();
  }
  // Night pips: seven moons to outlast, flanking the track ends.
  for (let i = 0; i < NIGHTS_TO_WIN; i++) {
    const px = cx - 108 + i * 16 + (i >= 3 ? 62 : 0);
    ctx.fillStyle = i < world.nightsSurvived ? '#ffe98a' : 'rgba(220,240,210,0.25)';
    ctx.beginPath();
    ctx.arc(px, 70, 4.6, 0, Math.PI * 2);
    ctx.fill();
    if (i >= world.nightsSurvived) {
      ctx.fillStyle = COLOURS.hudPanel;
      ctx.beginPath();
      ctx.arc(px + 2, 68.8, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.textAlign = 'left';
}

function drawObjective(ctx, world) {
  const cx = VIEW.width / 2;
  ctx.font = `bold 14px ${FONT}`;
  ctx.textAlign = 'center';
  let text;
  if (world.won) text = 'Endless nights — how long can you last?';
  else if (world.phase === 'dusk') text = 'Dusk falls — get to firelight!';
  else if (world.phase === 'night') text = `Survive night ${world.day} of ${NIGHTS_TO_WIN}`;
  else text = `Gather, craft, build — survive ${NIGHTS_TO_WIN} nights`;
  ctx.fillStyle = 'rgba(8,14,10,0.65)';
  const w = ctx.measureText(text).width + 26;
  ctx.beginPath();
  ctx.roundRect(cx - w / 2, 92, w, 24, 8);
  ctx.fill();
  ctx.fillStyle = COLOURS.text;
  ctx.fillText(text, cx, 109);
  ctx.textAlign = 'left';
}

const HOTBAR = ['wood', 'shard', 'cap', 'glow', 'fiber', 'meat', 'meal', 'axe', 'spear'];
const HOTBAR_LABELS = { wood: 'Timber', shard: 'Shard', cap: 'Cap', glow: 'Glow', fiber: 'Fiber', meat: 'Meat', meal: 'Meal', axe: 'Axe', spear: 'Spear' };

function drawHotbar(ctx, world, placing) {
  const slot = 50;
  const gap = 6;
  const total = HOTBAR.length * slot + (HOTBAR.length - 1) * gap;
  const x0 = VIEW.width / 2 - total / 2;
  const y0 = VIEW.height - slot - 14;
  const food = bestFood(world.player.inventory);
  HOTBAR.forEach((id, i) => {
    const x = x0 + i * (slot + gap);
    const n = countItem(world.player.inventory, id);
    panel(ctx, x, y0, slot, slot, 8);
    if (placing && placing === id) {
      ctx.strokeStyle = '#ffe98a';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(x - 1.5, y0 - 1.5, slot + 3, slot + 3, 9);
      ctx.stroke();
    }
    ctx.globalAlpha = n > 0 ? 1 : 0.32;
    drawItemIcon(ctx, id, x + slot / 2, y0 + slot / 2 - 2, 30);
    ctx.globalAlpha = 1;
    ctx.font = `bold 13px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillStyle = COLOURS.text;
    ctx.fillText(String(n), x + slot - 5, y0 + slot - 5);
    ctx.textAlign = 'left';
    ctx.font = `10px ${FONT}`;
    ctx.fillStyle = COLOURS.textDim;
    ctx.fillText(HOTBAR_LABELS[id], x + 5, y0 + 12);
    if (food === id) {
      ctx.fillStyle = '#ffe98a';
      ctx.font = `bold 10px ${FONT}`;
      ctx.fillText('Q eat', x + 5, y0 + slot - 5);
    }
  });
}

function drawMinimap(ctx, world) {
  const w = 168;
  const h = 118;
  const x = VIEW.width - w - 14;
  const y = 12;
  panel(ctx, x, y, w, h);
  const sx = (wx) => x + 6 + (wx / world.width) * (w - 12);
  const sy = (wy) => y + 6 + (wy / world.height) * (h - 12);
  ctx.fillStyle = COLOURS.pondLight;
  ctx.beginPath();
  ctx.ellipse(sx(world.pond.x), sy(world.pond.y), (world.pond.rx / world.width) * (w - 12), (world.pond.ry / world.height) * (h - 12), 0, 0, Math.PI * 2);
  ctx.fill();
  for (const s of world.structures) {
    ctx.fillStyle = s.kind === 'campfire' ? (s.fuel > 0 ? '#ffb36b' : '#8a8a8a') : s.kind === 'lantern' ? '#ffe98a' : '#a8d08d';
    ctx.beginPath();
    ctx.arc(sx(s.x), sy(s.y), s.kind === 'wall' ? 1.8 : 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const c of world.creatures) {
    if (c.dead) continue;
    if (c.kind === 'thornback') ctx.fillStyle = '#ff6b5e';
    else if (c.kind === 'wisp') ctx.fillStyle = '#a8d8ff';
    else ctx.fillStyle = 'rgba(170,230,170,0.7)';
    ctx.beginPath();
    ctx.arc(sx(c.x), sy(c.y), c.kind === 'glowhare' ? 1.6 : 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  const p = world.player;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(sx(p.x), sy(p.y), 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffe98a';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(sx(p.x), sy(p.y), 5.4, 0, Math.PI * 2);
  ctx.stroke();
  // View rectangle.
  ctx.strokeStyle = 'rgba(238,246,233,0.4)';
  ctx.lineWidth = 1;
  ctx.strokeRect(sx(world.camera.x - VIEW.width / 2), sy(world.camera.y - VIEW.height / 2), (VIEW.width / world.width) * (w - 12), (VIEW.height / world.height) * (h - 12));
}

function drawToasts(ctx, world) {
  ctx.font = `bold 17px ${FONT}`;
  ctx.textAlign = 'center';
  world.toasts.forEach((t, i) => {
    const alpha = clamp(t.life / 1.2, 0, 1);
    ctx.globalAlpha = alpha;
    const y = 132 + i * 30;
    const w = ctx.measureText(t.text).width + 30;
    ctx.fillStyle = 'rgba(10,18,12,0.78)';
    ctx.beginPath();
    ctx.roundRect(VIEW.width / 2 - w / 2, y - 20, w, 28, 9);
    ctx.fill();
    ctx.strokeStyle = COLOURS.hudEdge;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#ffe9b0';
    ctx.fillText(t.text, VIEW.width / 2, y);
  });
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}

function drawContextHint(ctx, world, placing) {
  const p = world.player;
  let hint = '';
  if (placing) {
    const recipe = RECIPES.find((r) => r.id === placing);
    hint = `Placing ${recipe.name} — click to build · Esc to cancel`;
  } else {
    let nearest = null;
    let bestD = 60;
    for (const n of world.nodes) {
      if (n.hp <= 0) continue;
      const d = Math.hypot(p.x - n.x, p.y - n.y) - n.radius;
      if (d < bestD) { bestD = d; nearest = n; }
    }
    if (nearest) {
      const yields = { tree: 'Timber', rock: 'Shard', bush: 'Sporecap', bramble: 'Fiber', glowcap: 'Glowshard' }[nearest.kind];
      hint = `Hold E — gather ${yields}`;
    } else if (nearFire(world)) {
      hint = 'By the fire — C to cook · E feeds it 1 Timber';
    } else if (p.hunger < 30 && bestFood(p.inventory)) {
      hint = 'Hungry — Q to eat';
    }
  }
  if (!hint) return;
  ctx.font = `bold 14.5px ${FONT}`;
  ctx.textAlign = 'center';
  const w = ctx.measureText(hint).width + 28;
  const x = VIEW.width / 2 - w / 2;
  const y = VIEW.height - 104;
  ctx.fillStyle = 'rgba(10,18,12,0.8)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, 27, 9);
  ctx.fill();
  ctx.strokeStyle = COLOURS.hudEdge;
  ctx.stroke();
  ctx.fillStyle = COLOURS.text;
  ctx.fillText(hint, VIEW.width / 2, y + 18.5);
  ctx.textAlign = 'left';
}

function drawControlsHint(ctx) {
  ctx.font = `12.5px ${FONT}`;
  ctx.fillStyle = 'rgba(238,246,233,0.75)';
  ctx.fillText('WASD move · E gather · Click attack · Q eat · C craft · P pause', 16, VIEW.height - 16);
}

/** Rows of the craft panel with their screen rectangles (main hit-tests clicks against these). */
export function craftPanelLayout(world) {
  const w = 348;
  const rowH = 62;
  const x = VIEW.width - w - 14;
  const y = 142;
  const fire = nearFire(world);
  return RECIPES.map((recipe, i) => ({
    recipe,
    x, y: y + 40 + i * rowH, w, h: rowH - 6,
    blocker: craftBlocker(world.player.inventory, recipe, fire),
  }));
}

export function drawCraftPanel(ctx, world, hoverIndex) {
  const rows = craftPanelLayout(world);
  const x = rows[0].x;
  const y = 142;
  const h = 40 + rows.length * 62 + 8;
  panel(ctx, x, y, rows[0].w, h, 12);
  ctx.font = `bold 17px ${FONT}`;
  ctx.fillStyle = COLOURS.text;
  ctx.fillText('Craft & Build', x + 14, y + 26);
  ctx.font = `12px ${FONT}`;
  ctx.fillStyle = COLOURS.textDim;
  ctx.fillText('keys 1–7 or click', x + 150, y + 26);
  rows.forEach((row, i) => {
    const { recipe, blocker } = row;
    const ok = !blocker;
    ctx.fillStyle = i === hoverIndex ? 'rgba(120,190,130,0.22)' : 'rgba(255,255,255,0.045)';
    ctx.beginPath();
    ctx.roundRect(row.x + 7, row.y, row.w - 14, row.h, 8);
    ctx.fill();
    ctx.strokeStyle = ok ? 'rgba(160,220,170,0.5)' : 'rgba(220,240,210,0.14)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.globalAlpha = ok ? 1 : 0.45;
    const iconId = recipe.kind === 'build' ? (recipe.id === 'campfire' ? 'glow' : recipe.id === 'lantern' ? 'glow' : recipe.id === 'wall' ? 'fiber' : 'wood') : recipe.id;
    drawItemIcon(ctx, iconId, row.x + 30, row.y + row.h / 2, 30);
    ctx.font = `bold 14.5px ${FONT}`;
    ctx.fillStyle = COLOURS.text;
    ctx.fillText(`${i + 1}. ${recipe.name}`, row.x + 52, row.y + 20);
    ctx.font = `12px ${FONT}`;
    ctx.fillStyle = COLOURS.textDim;
    ctx.fillText(recipe.blurb, row.x + 52, row.y + 37);
    ctx.font = `bold 11.5px ${FONT}`;
    ctx.fillStyle = ok ? '#ffe98a' : '#e8a0a0';
    const shortBlocker = { 'Missing materials': 'need materials', 'Needs a campfire': 'needs campfire', 'Already carried': 'carried' }[blocker] || blocker;
    ctx.fillText(ok ? costText(recipe) : `${costText(recipe)} · ${shortBlocker}`, row.x + 52, row.y + 52);
    ctx.globalAlpha = 1;
  });
}

/** The full in-game HUD. `ui`: {craftOpen, hoverIndex, placing}. */
export function drawHud(ctx, world, ui) {
  drawBars(ctx, world);
  drawDial(ctx, world);
  drawObjective(ctx, world);
  drawMinimap(ctx, world);
  drawHotbar(ctx, world, ui.placing);
  drawToasts(ctx, world);
  drawContextHint(ctx, world, ui.placing);
  drawControlsHint(ctx);
  if (ui.craftOpen) drawCraftPanel(ctx, world, ui.hoverIndex);
}

function centredText(ctx, text, y, size, colour, bold = true) {
  ctx.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(4,10,6,0.8)';
  ctx.fillText(text, VIEW.width / 2 + 2, y + 2);
  ctx.fillStyle = colour;
  ctx.fillText(text, VIEW.width / 2, y);
  ctx.textAlign = 'left';
}

export function drawTitleScreen(ctx, world, best) {
  ctx.fillStyle = 'rgba(6,14,10,0.45)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  centredText(ctx, 'SPOREWOOD', 210, 84, '#c9f2d8');
  centredText(ctx, 'Survive the glowmire nights', 252, 26, '#ffe98a');
  centredText(ctx, 'Gather by day. Craft light and walls. Hold the firelight against the Thornbacks.', 296, 17, COLOURS.text, false);
  centredText(ctx, 'Outlast seven nights to escape the wood.', 322, 17, COLOURS.text, false);
  const lines = [
    'WASD / arrows — move        Shift — sprint (burns hunger)',
    'Hold E — gather             Click / Space — attack',
    'Q — eat                     C — craft & build',
    'Feed campfires with Timber before they die.',
    'Wisps drink your warmth — firelight drives them off.',
  ];
  lines.forEach((line, i) => centredText(ctx, line, 380 + i * 27, 15.5, COLOURS.textDim, false));
  const pulse = 0.7 + 0.3 * Math.sin(performance.now() / 380);
  ctx.globalAlpha = pulse;
  centredText(ctx, 'Press Enter or click to begin', 560, 22, '#ffffff');
  ctx.globalAlpha = 1;
  if (best && best.nights > 0) {
    centredText(ctx, `Best so far: ${best.nights} nights · score ${best.score}`, 600, 15, COLOURS.textDim, false);
  }
}

export function drawPauseScreen(ctx) {
  ctx.fillStyle = 'rgba(6,14,10,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  centredText(ctx, 'Paused', 320, 44, '#c9f2d8');
  centredText(ctx, 'P or Esc — resume      R — restart the run', 372, 17, COLOURS.text, false);
}

function statsLines(world) {
  return [
    `Nights survived: ${world.nightsSurvived}`,
    `Beasts felled: ${world.stats.kills}`,
    `Gathered: ${world.stats.gathered}      Built: ${world.stats.built}`,
    `Score: ${scoreOf(world)}`,
  ];
}

export function drawGameOverScreen(ctx, world) {
  ctx.fillStyle = 'rgba(20,6,6,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  centredText(ctx, 'The Sporewood claims another', 240, 42, '#f0b8a8');
  centredText(ctx, `You fell on day ${world.day}, in the ${phaseLabel(world).toLowerCase()}.`, 282, 18, COLOURS.text, false);
  statsLines(world).forEach((line, i) => centredText(ctx, line, 340 + i * 30, 18, COLOURS.text, false));
  const pulse = 0.7 + 0.3 * Math.sin(performance.now() / 380);
  ctx.globalAlpha = pulse;
  centredText(ctx, 'Press Enter to try again', 520, 21, '#ffffff');
  ctx.globalAlpha = 1;
}

export function drawWinScreen(ctx, world) {
  ctx.fillStyle = 'rgba(8,20,12,0.5)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  centredText(ctx, 'Seven nights — you outlasted the Sporewood', 240, 38, '#ffe98a');
  centredText(ctx, 'Dawn breaks over the glowmire. The way home is open.', 282, 18, COLOURS.text, false);
  statsLines(world).forEach((line, i) => centredText(ctx, line, 340 + i * 30, 18, COLOURS.text, false));
  const pulse = 0.7 + 0.3 * Math.sin(performance.now() / 380);
  ctx.globalAlpha = pulse;
  centredText(ctx, 'Enter — endless nights      R — new run', 520, 21, '#ffffff');
  ctx.globalAlpha = 1;
}
