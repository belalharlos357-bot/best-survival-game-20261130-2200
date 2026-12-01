// Drawing the Sporewood: ground, pond, glowing flora, structures, creatures,
// the forager, particles, weather and the day-night light. Everything is drawn
// with canvas paths — no image files — so the world has one consistent art hand.

import { COLOURS, FIRE, ITEMS, PLAYER, VIEW, WALL } from './config.js';
import { darkness, inPond } from './world.js';
import { clamp, dist, makeRng } from './rng.js';

let groundPattern = null;
let lightCanvas = null;

function makeGroundPattern() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d');
  const rng = makeRng(4242);
  g.fillStyle = COLOURS.moss;
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 260; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const r = 8 + rng() * 42;
    g.fillStyle = rng() < 0.5 ? COLOURS.mossDark : COLOURS.mossLight;
    g.globalAlpha = 0.16 + rng() * 0.2;
    g.beginPath();
    g.ellipse(x, y, r, r * 0.6, rng() * 3, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 0.5;
  for (let i = 0; i < 60; i++) {
    g.fillStyle = rng() < 0.5 ? '#2a4d33' : '#356843';
    g.fillRect(rng() * 512, rng() * 512, 2, 5 + rng() * 6);
  }
  g.globalAlpha = 1;
  return c;
}

function shadow(ctx, x, y, rx, ry, alpha = 0.28) {
  ctx.fillStyle = `rgba(4,10,6,${alpha})`;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawGround(ctx, world, camX, camY) {
  if (!groundPattern) groundPattern = makeGroundPattern();
  const pat = ctx.createPattern(groundPattern, 'repeat');
  ctx.save();
  ctx.translate(-camX, -camY);
  ctx.fillStyle = pat;
  ctx.fillRect(camX - 20, camY - 20, VIEW.width + 40, VIEW.height + 40);
  ctx.restore();
  // The deep-wood border: a dark thicket ring the forager cannot pass.
  ctx.fillStyle = '#0e2114';
  ctx.fillRect(-camX, -camY, world.width, world.border);
  ctx.fillRect(-camX, world.height - world.border - camY, world.width, world.border);
  ctx.fillRect(-camX, -camY, world.border, world.height);
  ctx.fillRect(world.width - world.border - camX, -camY, world.border, world.height);
  ctx.strokeStyle = 'rgba(111,174,126,0.35)';
  ctx.lineWidth = 3;
  ctx.strokeRect(world.border - camX, world.border - camY, world.width - world.border * 2, world.height - world.border * 2);
}

function drawPond(ctx, world, camX, camY) {
  const p = world.pond;
  const x = p.x - camX;
  const y = p.y - camY;
  const grad = ctx.createRadialGradient(x, y, 10, x, y, p.rx);
  grad.addColorStop(0, COLOURS.pondLight);
  grad.addColorStop(1, COLOURS.pond);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(x, y, p.rx, p.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(190,230,240,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Sparkles drifting on the water.
  ctx.fillStyle = 'rgba(220,245,255,0.5)';
  for (let i = 0; i < 14; i++) {
    const a = (i * 2.399 + world.time * 0.15) % (Math.PI * 2);
    const rr = 0.35 + (i % 5) * 0.13;
    const sx = x + Math.cos(a) * p.rx * rr;
    const sy = y + Math.sin(a) * p.ry * rr;
    const tw = 1.6 + Math.sin(world.time * 2 + i * 1.7) * 1.1;
    ctx.beginPath();
    ctx.ellipse(sx, sy, tw * 2, tw, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawDecor(ctx, world, camX, camY) {
  for (const d of world.decor) {
    const x = d.x - camX;
    const y = d.y - camY;
    if (x < -30 || y < -30 || x > VIEW.width + 30 || y > VIEW.height + 30) continue;
    if (d.kind === 0) { // grass tuft
      ctx.strokeStyle = '#3f7a4a';
      ctx.lineWidth = 2;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(x + i * 3, y);
        ctx.quadraticCurveTo(x + i * 4, y - 6 * d.s, x + i * 6, y - 10 * d.s);
        ctx.stroke();
      }
    } else if (d.kind === 1) { // pale flower
      ctx.fillStyle = '#d9e8c9';
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + d.seed;
        ctx.beginPath();
        ctx.ellipse(x + Math.cos(a) * 3.4, y + Math.sin(a) * 3.4, 2.6, 1.8, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#f0c95e';
      ctx.beginPath();
      ctx.arc(x, y, 1.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (d.kind === 2) { // stone
      ctx.fillStyle = '#5d6b63';
      ctx.beginPath();
      ctx.ellipse(x, y, 6 * d.s, 4 * d.s, d.seed, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#71837a';
      ctx.beginPath();
      ctx.ellipse(x - 1.5, y - 1.5, 3.4 * d.s, 2.2 * d.s, d.seed, 0, Math.PI * 2);
      ctx.fill();
    } else { // tiny glow mushroom
      const pulse = 0.6 + 0.4 * Math.sin(world.time * 2 + d.seed * 7);
      ctx.fillStyle = '#7a5a3a';
      ctx.fillRect(x - 1.2, y - 4, 2.4, 4);
      ctx.fillStyle = `rgba(140,240,220,${0.55 + pulse * 0.4})`;
      ctx.beginPath();
      ctx.ellipse(x, y - 4.5, 4.4 * d.s, 2.6 * d.s, 0, Math.PI, 0);
      ctx.fill();
    }
  }
}

function drawNode(ctx, world, n, camX, camY) {
  const x = n.x - camX + (n.shake > 0 ? Math.sin(world.time * 60) * 2.2 * n.shake : 0);
  const y = n.y - camY;
  if (x < -70 || y < -90 || x > VIEW.width + 70 || y > VIEW.height + 70) return;
  const dark = darkness(world);
  if (n.hp <= 0) {
    // A sprout where the node will regrow.
    ctx.strokeStyle = '#4d8a58';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 3, y - 6, x + 6, y - 9);
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x - 3, y - 5, x - 6, y - 7);
    ctx.stroke();
    return;
  }
  shadow(ctx, x, y + 4, n.radius + 4, (n.radius + 4) * 0.4);
  const hpFrac = n.hp / n.maxHp;
  if (n.kind === 'tree') {
    // Glowcap tree: pale trunk, broad spotted cap, glowing gills.
    ctx.fillStyle = '#8a6a4a';
    ctx.beginPath();
    ctx.moveTo(x - 5, y + 2);
    ctx.quadraticCurveTo(x - 3, y - 20, x - 2, y - 34);
    ctx.lineTo(x + 3, y - 34);
    ctx.quadraticCurveTo(x + 4, y - 18, x + 6, y + 2);
    ctx.fill();
    const capW = 30 * (0.55 + hpFrac * 0.45);
    ctx.fillStyle = '#2e7d6b';
    ctx.beginPath();
    ctx.ellipse(x, y - 36, capW, capW * 0.52, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#3a9a83';
    ctx.beginPath();
    ctx.ellipse(x - capW * 0.2, y - 40, capW * 0.55, capW * 0.3, -0.3, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = `rgba(150,255,230,${0.25 + dark * 0.55})`;
    ctx.beginPath();
    ctx.ellipse(x, y - 34, capW * 0.92, 4.5, 0, 0, Math.PI);
    ctx.fill();
    ctx.fillStyle = 'rgba(230,255,245,0.8)';
    for (const [ox, oy, r] of [[-14, -44, 3.2], [6, -50, 2.4], [16, -41, 2.8], [-4, -38, 2]]) {
      ctx.beginPath();
      ctx.arc(x + ox * hpFrac, y + oy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (n.kind === 'rock') {
    // Crystal cluster.
    const shards = [[0, -26, 9], [-11, -16, 7], [11, -18, 8], [-5, -10, 5], [6, -9, 5]];
    for (const [ox, oy, w] of shards) {
      const h = -oy * (0.5 + hpFrac * 0.5);
      ctx.fillStyle = '#7fb6c9';
      ctx.beginPath();
      ctx.moveTo(x + ox - w / 2, y + 2);
      ctx.lineTo(x + ox, y + 2 - h);
      ctx.lineTo(x + ox + w / 2, y + 2);
      ctx.fill();
      ctx.fillStyle = '#bfe6f2';
      ctx.beginPath();
      ctx.moveTo(x + ox, y + 2 - h);
      ctx.lineTo(x + ox + w / 2, y + 2);
      ctx.lineTo(x + ox, y + 2);
      ctx.fill();
    }
    ctx.fillStyle = `rgba(160,230,255,${dark * 0.35})`;
    ctx.beginPath();
    ctx.ellipse(x, y - 8, 18, 12, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (n.kind === 'bush') {
    // Sporecap bush: leafy mound with pink caps.
    ctx.fillStyle = '#2c5a37';
    ctx.beginPath();
    ctx.ellipse(x, y - 6, 19, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#386f45';
    ctx.beginPath();
    ctx.ellipse(x - 5, y - 11, 12, 8, -0.3, 0, Math.PI * 2);
    ctx.fill();
    const caps = Math.ceil(hpFrac * 5);
    const spots = [[-10, -12], [2, -16], [11, -10], [-3, -7], [7, -4]];
    for (let i = 0; i < caps; i++) {
      const [ox, oy] = spots[i];
      ctx.fillStyle = '#e8b4d8';
      ctx.beginPath();
      ctx.ellipse(x + ox, y + oy, 4.6, 3, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#f6d7ec';
      ctx.beginPath();
      ctx.arc(x + ox - 1.2, y + oy - 1.6, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (n.kind === 'bramble') {
    // Thorny vines — the fiber source.
    ctx.strokeStyle = '#4a5d3a';
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      const a = n.seed + i * 1.7;
      ctx.beginPath();
      ctx.moveTo(x - 12, y + 2);
      ctx.quadraticCurveTo(x + Math.cos(a) * 14, y - 12 - i * 2, x + 12, y - 2 - i * 3);
      ctx.stroke();
    }
    ctx.fillStyle = '#c9d8b0';
    for (let i = 0; i < 6; i++) {
      const a = n.seed * 2 + i * 1.05;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 11, y - 7 + Math.sin(a) * 5, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#a8d08d';
    ctx.beginPath();
    ctx.ellipse(x + 6, y - 14, 4, 2.4, 0.6, 0, Math.PI * 2);
    ctx.fill();
  } else if (n.kind === 'glowcap') {
    // Cluster of small lantern mushrooms — the glowshard source.
    const pulse = 0.7 + 0.3 * Math.sin(world.time * 2.4 + n.seed * 9);
    const spots = [[0, -12, 7], [-9, -7, 5], [9, -8, 5.4], [-4, -3, 4], [5, -2, 4]];
    const count = Math.max(1, Math.ceil(hpFrac * spots.length));
    for (let i = 0; i < count; i++) {
      const [ox, oy, r] = spots[i];
      ctx.fillStyle = '#6b5138';
      ctx.fillRect(x + ox - 1.4, y + oy, 2.8, -oy * 0.7);
      ctx.fillStyle = `rgba(255,233,138,${0.75 * pulse})`;
      ctx.beginPath();
      ctx.ellipse(x + ox, y + oy, r, r * 0.6, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,250,210,0.9)';
      ctx.beginPath();
      ctx.arc(x + ox - r * 0.25, y + oy - r * 0.3, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Gather prompt ring on the nearest node.
  const p = world.player;
  if (dist(p.x, p.y, n.x, n.y) - n.radius < PLAYER.gatherRange) {
    ctx.strokeStyle = 'rgba(255,240,180,0.75)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.ellipse(x, y + 3, n.radius + 7, (n.radius + 7) * 0.45, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawStructure(ctx, world, s, camX, camY) {
  const x = s.x - camX;
  const y = s.y - camY;
  if (x < -80 || y < -90 || x > VIEW.width + 80 || y > VIEW.height + 90) return;
  shadow(ctx, x, y + 4, 20, 8);
  if (s.kind === 'campfire') {
    ctx.fillStyle = '#5d6b63';
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(x + Math.cos(a) * 15, y + Math.sin(a) * 8, 4.4, 3.2, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#6b4a2e';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x - 9, y + 3); ctx.lineTo(x + 8, y - 3);
    ctx.moveTo(x - 7, y - 3); ctx.lineTo(x + 9, y + 3);
    ctx.stroke();
    if (s.fuel > 0) {
      const flick = 1 + Math.sin(world.time * 11 + s.seed) * 0.14 + Math.sin(world.time * 23) * 0.07;
      const h = 22 * flick * clamp(s.fuel / 40, 0.35, 1);
      ctx.fillStyle = '#e8722a';
      ctx.beginPath();
      ctx.moveTo(x - 8, y + 1);
      ctx.quadraticCurveTo(x - 3, y - h * 0.6, x, y - h);
      ctx.quadraticCurveTo(x + 4, y - h * 0.55, x + 8, y + 1);
      ctx.fill();
      ctx.fillStyle = '#f5b83d';
      ctx.beginPath();
      ctx.moveTo(x - 4.5, y + 1);
      ctx.quadraticCurveTo(x - 1, y - h * 0.45, x + 1, y - h * 0.66);
      ctx.quadraticCurveTo(x + 3.5, y - h * 0.4, x + 4.5, y + 1);
      ctx.fill();
      ctx.fillStyle = '#ffe98a';
      ctx.beginPath();
      ctx.ellipse(x, y - 2, 3.4, 2.4, 0, 0, Math.PI * 2);
      ctx.fill();
      // Fuel gauge.
      ctx.fillStyle = 'rgba(10,16,12,0.7)';
      ctx.fillRect(x - 14, y + 10, 28, 4);
      ctx.fillStyle = s.fuel < 25 ? '#e5534b' : '#f5b83d';
      ctx.fillRect(x - 14, y + 10, 28 * clamp(s.fuel / FIRE.campfireFuelSeconds, 0, 1), 4);
    } else {
      ctx.fillStyle = '#3a3a3a';
      ctx.beginPath();
      ctx.ellipse(x, y, 7, 3.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(200,200,200,0.35)';
      ctx.beginPath();
      ctx.ellipse(x + Math.sin(world.time) * 2, y - 12 - (world.time * 6 + s.seed) % 14, 3, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (s.kind === 'lantern') {
    ctx.fillStyle = '#5a4632';
    ctx.fillRect(x - 2, y - 26, 4, 28);
    ctx.fillRect(x - 8, y - 28, 16, 3.4);
    const pulse = 0.85 + 0.15 * Math.sin(world.time * 3 + s.seed * 5);
    ctx.fillStyle = `rgba(255,233,138,${pulse})`;
    ctx.beginPath();
    ctx.ellipse(x, y - 19, 5.4, 6.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3a2e20';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(x - 5.4, y - 25.4, 10.8, 12.8);
  } else if (s.kind === 'wall') {
    const frac = clamp(s.hp / WALL.hp, 0, 1);
    ctx.strokeStyle = '#4a5d3a';
    ctx.lineWidth = 5;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(x - 18, y + 4 - i * 3);
      ctx.quadraticCurveTo(x, y - 16 - i * 4, x + 18, y + 2 - i * 3);
      ctx.stroke();
    }
    ctx.fillStyle = '#c9d8b0';
    for (let i = 0; i < 8; i++) {
      const a = s.seed + i * 0.9;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * 14, y - 8 + Math.sin(a) * 6);
      ctx.lineTo(x + Math.cos(a) * 17, y - 14 + Math.sin(a) * 6);
      ctx.lineTo(x + Math.cos(a) * 11, y - 12 + Math.sin(a) * 6);
      ctx.fill();
    }
    if (frac < 0.99) {
      ctx.fillStyle = 'rgba(10,16,12,0.7)';
      ctx.fillRect(x - 15, y + 8, 30, 4);
      ctx.fillStyle = frac < 0.3 ? '#e5534b' : '#a8d08d';
      ctx.fillRect(x - 15, y + 8, 30 * frac, 4);
    }
  } else if (s.kind === 'leanto') {
    ctx.fillStyle = '#5a4632';
    ctx.beginPath();
    ctx.moveTo(x - 22, y + 4);
    ctx.lineTo(x, y - 26);
    ctx.lineTo(x + 22, y + 4);
    ctx.lineTo(x + 14, y + 4);
    ctx.lineTo(x, y - 16);
    ctx.lineTo(x - 14, y + 4);
    ctx.fill();
    ctx.fillStyle = '#3f7a4a';
    ctx.beginPath();
    ctx.moveTo(x - 24, y + 2);
    ctx.lineTo(x, y - 28);
    ctx.lineTo(x + 24, y + 2);
    ctx.lineTo(x + 16, y + 2);
    ctx.lineTo(x, y - 18);
    ctx.lineTo(x - 16, y + 2);
    ctx.fill();
    ctx.fillStyle = '#241a12';
    ctx.beginPath();
    ctx.moveTo(x - 9, y + 4);
    ctx.lineTo(x, y - 12);
    ctx.lineTo(x + 9, y + 4);
    ctx.fill();
  }
}

function drawCreature(ctx, world, c, camX, camY) {
  const x = c.x - camX;
  const y = c.y - camY;
  if (x < -80 || y < -80 || x > VIEW.width + 80 || y > VIEW.height + 80) return;
  const fade = c.dead ? clamp(1 - c.deathTime / 1.2, 0, 1) : 1;
  ctx.save();
  ctx.globalAlpha = fade;
  const bob = Math.sin(c.walkPhase) * 1.6;
  const flip = Math.cos(c.facing) < 0 ? -1 : 1;
  if (c.kind === 'thornback') {
    shadow(ctx, x, y + 12, 27, 9);
    ctx.translate(x, y + bob * 0.4);
    ctx.scale(flip * 1.3, 1.3);
    // Legs.
    ctx.fillStyle = '#241d18';
    const legSwing = Math.sin(c.walkPhase * 2) * 3;
    ctx.fillRect(-13 + legSwing, 4, 5, 9);
    ctx.fillRect(8 - legSwing, 4, 5, 9);
    // Body.
    ctx.fillStyle = c.hurtFlash > 0.4 ? '#8a6a5a' : '#3a2f28';
    ctx.beginPath();
    ctx.ellipse(0, -2, 21, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    // Thorns along the back.
    ctx.fillStyle = '#d8c9a3';
    for (let i = 0; i < 6; i++) {
      const tx = -16 + i * 6;
      const th = 9 + Math.sin(i * 2.1 + c.walkPhase * 0.2) * 2;
      ctx.beginPath();
      ctx.moveTo(tx - 2.4, -11);
      ctx.lineTo(tx, -11 - th);
      ctx.lineTo(tx + 2.4, -11);
      ctx.fill();
    }
    // Head + snout + tusks.
    ctx.fillStyle = c.hurtFlash > 0.4 ? '#97755f' : '#46382e';
    ctx.beginPath();
    ctx.ellipse(17, 0, 10, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8ddc0';
    ctx.beginPath();
    ctx.moveTo(23, 4); ctx.lineTo(28, 1); ctx.lineTo(24, 7);
    ctx.fill();
    // Glowing amber eye.
    ctx.fillStyle = '#ffb36b';
    ctx.beginPath();
    ctx.arc(19, -3, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,160,60,0.35)';
    ctx.beginPath();
    ctx.arc(19, -3, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (c.kind === 'wisp') {
    const hover = Math.sin(world.time * 3 + c.walkPhase) * 3;
    ctx.translate(x, y + hover);
    const pulse = 0.8 + 0.2 * Math.sin(world.time * 5 + c.walkPhase * 3);
    ctx.fillStyle = `rgba(140,200,255,${0.22 * pulse})`;
    ctx.beginPath();
    ctx.arc(0, 0, 17 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = c.hurtFlash > 0.4 ? '#ffffff' : '#bfe3ff';
    ctx.beginPath();
    ctx.ellipse(0, 0, 8, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    // Wispy tail.
    ctx.fillStyle = 'rgba(160,215,255,0.55)';
    ctx.beginPath();
    ctx.moveTo(-5, 6);
    ctx.quadraticCurveTo(Math.sin(world.time * 6 + c.walkPhase) * 4, 14, 0, 18);
    ctx.quadraticCurveTo(Math.cos(world.time * 5) * 4, 13, 5, 6);
    ctx.fill();
    // Cold hollow eyes.
    ctx.fillStyle = '#12304a';
    ctx.beginPath();
    ctx.ellipse(-2.6, -1.5, 1.5, 2.4, 0, 0, Math.PI * 2);
    ctx.ellipse(2.6, -1.5, 1.5, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Glowhare.
    shadow(ctx, x, y + 6, 11, 4, 0.22);
    ctx.translate(x, y + bob * 0.7);
    ctx.scale(flip, 1);
    ctx.fillStyle = c.hurtFlash > 0.4 ? '#e8e2d0' : '#b8c4a8';
    ctx.beginPath();
    ctx.ellipse(0, 0, 10, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(8, -4, 5, 0, Math.PI * 2);
    ctx.fill();
    // Long ears.
    ctx.fillStyle = '#9fb08e';
    ctx.beginPath();
    ctx.ellipse(6, -12, 2, 6, -0.25, 0, Math.PI * 2);
    ctx.ellipse(10, -12, 2, 6, 0.2, 0, Math.PI * 2);
    ctx.fill();
    // Glowing belly patch + eye.
    ctx.fillStyle = 'rgba(190,255,200,0.75)';
    ctx.beginPath();
    ctx.ellipse(0, 3, 6, 3.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1c2a1c';
    ctx.beginPath();
    ctx.arc(10, -5, 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // Health bar when hurt.
  if (!c.dead && c.hp < c.maxHp && c.kind !== 'glowhare') {
    ctx.fillStyle = 'rgba(10,16,12,0.7)';
    ctx.fillRect(x - 16, y - 30, 32, 4.5);
    ctx.fillStyle = '#e5534b';
    ctx.fillRect(x - 16, y - 30, 32 * clamp(c.hp / c.maxHp, 0, 1), 4.5);
  }
}

function drawPlayer(ctx, world, camX, camY) {
  const p = world.player;
  const x = p.x - camX;
  const y = p.y - camY;
  const bob = p.moving ? Math.abs(Math.sin(p.walkPhase)) * 2.4 : Math.sin(world.time * 2) * 0.6;
  shadow(ctx, x, y + 12, 13, 5);
  ctx.save();
  ctx.translate(x, y - bob);
  const flip = Math.cos(p.facing) < 0 ? -1 : 1;
  ctx.scale(flip, 1);
  const hurt = p.hurtT > 0 && Math.sin(world.time * 40) > -0.2;
  // Cloak.
  ctx.fillStyle = hurt ? '#c9e2d8' : '#2e6b5e';
  ctx.beginPath();
  ctx.moveTo(-9, 12);
  ctx.quadraticCurveTo(-11, -4, -5, -12);
  ctx.lineTo(6, -12);
  ctx.quadraticCurveTo(11, -3, 9, 12);
  ctx.quadraticCurveTo(0, 15, -9, 12);
  ctx.fill();
  ctx.fillStyle = hurt ? '#a8c8bc' : '#25584d';
  ctx.beginPath();
  ctx.moveTo(-9, 12);
  ctx.quadraticCurveTo(-11, -4, -5, -12);
  ctx.lineTo(-1, -12);
  ctx.quadraticCurveTo(-4, 0, -3, 13);
  ctx.fill();
  // Satchel.
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(-11, 2, 6, 7);
  ctx.fillStyle = '#a8743f';
  ctx.fillRect(-11, 2, 6, 2.4);
  // Head + hood.
  ctx.fillStyle = '#f0c8a0';
  ctx.beginPath();
  ctx.arc(1, -14, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = hurt ? '#c9e2d8' : '#357a68';
  ctx.beginPath();
  ctx.arc(0, -15, 7.4, Math.PI * 0.95, Math.PI * 2.05);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-7, -14);
  ctx.quadraticCurveTo(0, -24, 8, -15);
  ctx.lineTo(5, -12);
  ctx.quadraticCurveTo(0, -17, -5, -12);
  ctx.fill();
  // Eye.
  ctx.fillStyle = '#22301f';
  ctx.beginPath();
  ctx.arc(4, -14, 1.2, 0, Math.PI * 2);
  ctx.fill();
  // Spear in hand (drawn when carried), swing sweeps with swingT.
  const hasSpear = (p.inventory.spear || 0) > 0;
  const swing = p.swingT > 0 ? (0.22 - p.swingT) / 0.22 : 0;
  ctx.save();
  ctx.translate(7, -4);
  ctx.rotate(-0.5 + swing * 1.7);
  if (hasSpear) {
    ctx.strokeStyle = '#8a6a45';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.lineTo(0, -22);
    ctx.stroke();
    ctx.fillStyle = '#cfe8f2';
    ctx.beginPath();
    ctx.moveTo(-3, -22);
    ctx.lineTo(0, -31);
    ctx.lineTo(3, -22);
    ctx.fill();
  } else {
    ctx.fillStyle = '#f0c8a0';
    ctx.beginPath();
    ctx.arc(0, -4, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.restore();
  // Swing arc flash.
  if (p.swingT > 0) {
    ctx.strokeStyle = `rgba(255,240,190,${p.swingT * 2.4})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(x, y, PLAYER.attackRange * 0.72, p.facing - PLAYER.attackArc / 2, p.facing + PLAYER.attackArc / 2);
    ctx.stroke();
  }
  // Gather progress.
  if (p.gatherTarget) {
    const swingTime = (p.inventory.axe || 0) > 0 ? PLAYER.axeGatherSeconds : PLAYER.gatherSeconds;
    ctx.fillStyle = 'rgba(10,16,12,0.7)';
    ctx.fillRect(x - 15, y - 36, 30, 4.5);
    ctx.fillStyle = '#ffe98a';
    ctx.fillRect(x - 15, y - 36, 30 * clamp(p.gatherT / swingTime, 0, 1), 4.5);
  }
}

/** A small drawn icon for an inventory item (shared by drops and the HUD). */
export function drawItemIcon(ctx, id, x, y, size) {
  const s = size / 24;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  if (id === 'wood') {
    ctx.fillStyle = '#8a5a33';
    ctx.fillRect(-9, -3, 18, 6);
    ctx.fillStyle = '#c99a63';
    ctx.beginPath(); ctx.ellipse(9, 0, 3, 3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#a8743f';
    ctx.fillRect(-9, -3, 18, 2);
  } else if (id === 'shard') {
    ctx.fillStyle = '#9fd8e8';
    ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(5, 2); ctx.lineTo(2, 9); ctx.lineTo(-3, 9); ctx.lineTo(-5, 0); ctx.fill();
    ctx.fillStyle = '#dff4fb';
    ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(5, 2); ctx.lineTo(0, 3); ctx.fill();
  } else if (id === 'cap') {
    ctx.fillStyle = '#f3e2d0';
    ctx.fillRect(-2, 0, 4, 7);
    ctx.fillStyle = '#e8b4d8';
    ctx.beginPath(); ctx.ellipse(0, 0, 9, 5.4, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#f9e6f3';
    ctx.beginPath(); ctx.arc(-3, -3, 1.6, 0, Math.PI * 2); ctx.arc(3, -2, 1.2, 0, Math.PI * 2); ctx.fill();
  } else if (id === 'glow') {
    ctx.fillStyle = 'rgba(255,233,138,0.4)';
    ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffe98a';
    ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(4, 0); ctx.lineTo(0, 8); ctx.lineTo(-4, 0); ctx.fill();
    ctx.fillStyle = '#fffbe0';
    ctx.beginPath(); ctx.arc(-1, -2, 1.8, 0, Math.PI * 2); ctx.fill();
  } else if (id === 'fiber') {
    ctx.strokeStyle = '#a8d08d';
    ctx.lineWidth = 2.4;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 4 - 4, 8);
      ctx.quadraticCurveTo(i * 4, 0, i * 4 + 4, -8);
      ctx.stroke();
    }
    ctx.strokeStyle = '#7ba85e';
    ctx.beginPath(); ctx.moveTo(-8, 2); ctx.lineTo(8, -2); ctx.stroke();
  } else if (id === 'meat') {
    ctx.fillStyle = '#e88a7a';
    ctx.beginPath(); ctx.ellipse(-1, 0, 8, 5.6, -0.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f3d9c8';
    ctx.beginPath(); ctx.ellipse(6, 4, 3.4, 2.2, -0.4, 0, Math.PI * 2); ctx.fill();
  } else if (id === 'meal') {
    ctx.fillStyle = '#7a4a28';
    ctx.beginPath(); ctx.ellipse(0, 4, 10, 4.4, 0, 0, Math.PI); ctx.fill();
    ctx.fillStyle = '#f0a35e';
    ctx.beginPath(); ctx.ellipse(0, 2, 8.4, 3.6, 0, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-3, -2); ctx.quadraticCurveTo(-5, -6, -3, -9); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(2, -2); ctx.quadraticCurveTo(0, -6, 2, -9); ctx.stroke();
  } else if (id === 'axe') {
    ctx.strokeStyle = '#8a6a45';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-6, 9); ctx.lineTo(4, -8); ctx.stroke();
    ctx.fillStyle = '#cfe8f2';
    ctx.beginPath(); ctx.moveTo(2, -10); ctx.lineTo(10, -6); ctx.lineTo(8, 1); ctx.lineTo(3, -2); ctx.fill();
  } else if (id === 'spear') {
    ctx.strokeStyle = '#8a6a45';
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(-7, 9); ctx.lineTo(5, -6); ctx.stroke();
    ctx.fillStyle = '#cfe8f2';
    ctx.beginPath(); ctx.moveTo(4, -6); ctx.lineTo(10, -11); ctx.lineTo(9, -3); ctx.fill();
  }
  ctx.restore();
}

function drawDrops(ctx, world, camX, camY) {
  for (const d of world.drops) {
    const x = d.x - camX;
    const y = d.y - camY + Math.sin(world.time * 3 + d.bob) * 2;
    shadow(ctx, x, y + 8, 9, 3.4, 0.25);
    ctx.fillStyle = 'rgba(255,240,180,0.22)';
    ctx.beginPath();
    ctx.arc(x, y, 13, 0, Math.PI * 2);
    ctx.fill();
    drawItemIcon(ctx, d.id, x, y, 24);
  }
}

function drawParticles(ctx, world, camX, camY) {
  for (const pt of world.particles) {
    const x = pt.x - camX;
    const y = pt.y - camY;
    const t = 1 - pt.life / pt.maxLife;
    if (pt.kind === 'leaf') {
      ctx.fillStyle = `rgba(120,190,110,${t})`;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(pt.life * 6);
      ctx.fillRect(-pt.size / 2, -pt.size / 4, pt.size, pt.size / 2);
      ctx.restore();
    } else if (pt.kind === 'spark') {
      ctx.fillStyle = `rgba(255,220,130,${t})`;
      ctx.beginPath(); ctx.arc(x, y, pt.size * 0.7, 0, Math.PI * 2); ctx.fill();
    } else if (pt.kind === 'ember') {
      ctx.fillStyle = `rgba(255,${140 + Math.floor(t * 80)},60,${t})`;
      ctx.beginPath(); ctx.arc(x, y, pt.size * 0.55, 0, Math.PI * 2); ctx.fill();
    } else if (pt.kind === 'frost') {
      ctx.fillStyle = `rgba(190,230,255,${t * 0.9})`;
      ctx.beginPath(); ctx.arc(x, y, pt.size * 0.8, 0, Math.PI * 2); ctx.fill();
    } else if (pt.kind === 'spore') {
      ctx.fillStyle = `rgba(170,255,230,${t * 0.5})`;
      ctx.beginPath(); ctx.arc(x, y, pt.size * 0.6, 0, Math.PI * 2); ctx.fill();
    }
  }
}

/** Punch light holes into the darkness: fires, lanterns, glow flora, wisps, the forager. */
function drawLighting(ctx, world, camX, camY) {
  const dark = darkness(world);
  if (dark <= 0.02 && world.rain < 0.05) return;
  if (!lightCanvas) {
    lightCanvas = document.createElement('canvas');
    lightCanvas.width = VIEW.width;
    lightCanvas.height = VIEW.height;
  }
  const g = lightCanvas.getContext('2d');
  g.clearRect(0, 0, VIEW.width, VIEW.height);
  const alpha = dark * 0.79;
  g.fillStyle = world.phase === 'dusk' || world.phase === 'dawn'
    ? `rgba(40,22,54,${alpha})`
    : `rgba(10,16,38,${alpha})`;
  g.fillRect(0, 0, VIEW.width, VIEW.height);
  g.globalCompositeOperation = 'destination-out';
  const hole = (x, y, r, strength) => {
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(0,0,0,${strength})`);
    grad.addColorStop(0.55, `rgba(0,0,0,${strength * 0.55})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  };
  for (const s of world.structures) {
    if (s.kind === 'campfire' && s.fuel > 0) {
      const flick = 1 + Math.sin(world.time * 9 + s.seed * 3) * 0.05;
      hole(s.x - camX, s.y - camY, FIRE.campfireRadius * flick, 0.96);
    } else if (s.kind === 'lantern') {
      hole(s.x - camX, s.y - camY - 16, FIRE.lanternRadius, 0.85);
    }
  }
  for (const n of world.nodes) {
    if (n.hp <= 0) continue;
    if (n.kind === 'glowcap') hole(n.x - camX, n.y - camY, 52, 0.4);
    else if (n.kind === 'tree') hole(n.x - camX, n.y - camY - 30, 44, 0.3);
    else if (n.kind === 'rock') hole(n.x - camX, n.y - camY, 30, 0.22);
  }
  for (const c of world.creatures) {
    if (c.dead) continue;
    if (c.kind === 'wisp') hole(c.x - camX, c.y - camY, 66, 0.55);
    else if (c.kind === 'glowhare') hole(c.x - camX, c.y - camY, 30, 0.3);
  }
  const p = world.player;
  hole(p.x - camX, p.y - camY, FIRE.playerGlowRadius, 0.62);
  g.globalCompositeOperation = 'source-over';
  ctx.drawImage(lightCanvas, 0, 0);
  // Warm tint inside firelight.
  ctx.save();
  ctx.globalCompositeOperation = 'overlay';
  for (const s of world.structures) {
    if (s.kind !== 'campfire' || s.fuel <= 0) continue;
    const x = s.x - camX;
    const y = s.y - camY;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, FIRE.campfireRadius);
    grad.addColorStop(0, 'rgba(255,170,80,0.5)');
    grad.addColorStop(1, 'rgba(255,170,80,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, FIRE.campfireRadius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // Dawn / dusk colour wash.
  if (world.phase === 'dawn' || world.phase === 'dusk') {
    const wash = world.phase === 'dawn' ? (1 - world.phaseT) * 0.16 : world.phaseT * 0.2;
    ctx.fillStyle = world.phase === 'dawn' ? `rgba(255,166,88,${wash})` : `rgba(150,70,120,${wash})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
}

function drawRain(ctx, world) {
  if (world.rain < 0.05) return;
  ctx.strokeStyle = `rgba(190,220,240,${0.4 * world.rain})`;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  const t = world.time * 900;
  for (let i = 0; i < 130; i++) {
    const x = ((i * 197.3 + t * 0.35) % (VIEW.width + 60)) - 30;
    const y = ((i * 311.7 + t) % (VIEW.height + 40)) - 20;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 4, y + 13);
  }
  ctx.stroke();
  // Splashes.
  ctx.strokeStyle = `rgba(190,220,240,${0.3 * world.rain})`;
  for (let i = 0; i < 22; i++) {
    const x = (i * 173.9 + Math.floor(world.time * 3) * 61) % VIEW.width;
    const y = (i * 257.3 + Math.floor(world.time * 3) * 97) % VIEW.height;
    const r = 2 + ((world.time * 3 + i) % 1) * 5;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.4, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

/** Red edge arrows: danger the camera has not reached yet still reads. */
function drawDangerArrows(ctx, world, camX, camY) {
  const p = world.player;
  for (const c of world.creatures) {
    if (c.dead || c.kind === 'glowhare') continue;
    if (c.kind === 'thornback' && c.state !== 'hunt' && c.state !== 'lunge') continue;
    const sx = c.x - camX;
    const sy = c.y - camY;
    if (sx > -20 && sx < VIEW.width + 20 && sy > -20 && sy < VIEW.height + 20) continue;
    const d = dist(p.x, p.y, c.x, c.y);
    if (d > 900) continue;
    const angle = Math.atan2(c.y - p.y, c.x - p.x);
    const cx = VIEW.width / 2 + Math.cos(angle) * (VIEW.width / 2 - 46);
    const cy = VIEW.height / 2 + Math.sin(angle) * (VIEW.height / 2 - 46);
    const pulse = 0.65 + 0.35 * Math.sin(world.time * 6);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.fillStyle = c.kind === 'wisp' ? `rgba(150,205,255,${pulse})` : `rgba(255,90,80,${pulse})`;
    ctx.beginPath();
    ctx.moveTo(12, 0);
    ctx.lineTo(-6, -8);
    ctx.lineTo(-2, 0);
    ctx.lineTo(-6, 8);
    ctx.fill();
    ctx.restore();
  }
}

/** The build ghost that follows the mouse in placement mode. */
export function drawPlacementGhost(ctx, world, kind, x, y, valid, camX, camY) {
  const sx = x - camX;
  const sy = y - camY;
  ctx.save();
  ctx.globalAlpha = 0.75;
  const fake = { kind, x, y, hp: WALL.hp, fuel: FIRE.campfireFuelSeconds, seed: 3 };
  drawStructure(ctx, world, fake, camX, camY);
  ctx.strokeStyle = valid ? 'rgba(160,255,170,0.9)' : 'rgba(255,100,90,0.9)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.ellipse(sx, sy + 3, 26, 13, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  if (kind === 'campfire' || kind === 'lantern') {
    ctx.strokeStyle = valid ? 'rgba(255,220,140,0.35)' : 'rgba(255,100,90,0.25)';
    ctx.beginPath();
    ctx.arc(sx, sy, kind === 'campfire' ? FIRE.campfireRadius : FIRE.lanternRadius, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/** Draw one whole frame of the world (HUD is hud.js's job). */
export function drawWorld(ctx, world) {
  const camX = world.camera.x - VIEW.width / 2;
  const camY = world.camera.y - VIEW.height / 2;
  drawGround(ctx, world, camX, camY);
  drawPond(ctx, world, camX, camY);
  drawDecor(ctx, world, camX, camY);

  // Depth-sort everything that stands on the ground.
  const drawables = [];
  for (const n of world.nodes) drawables.push({ y: n.y, draw: () => drawNode(ctx, world, n, camX, camY) });
  for (const s of world.structures) drawables.push({ y: s.y, draw: () => drawStructure(ctx, world, s, camX, camY) });
  for (const c of world.creatures) drawables.push({ y: c.y, draw: () => drawCreature(ctx, world, c, camX, camY) });
  drawables.push({ y: world.player.y, draw: () => drawPlayer(ctx, world, camX, camY) });
  drawables.sort((a, b) => a.y - b.y);
  drawDrops(ctx, world, camX, camY);
  for (const d of drawables) d.draw();

  drawParticles(ctx, world, camX, camY);
  drawLighting(ctx, world, camX, camY);
  drawRain(ctx, world);

  // Floating pickup text.
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const f of world.floaters) {
    ctx.globalAlpha = clamp(f.life, 0, 1);
    ctx.fillStyle = 'rgba(8,14,10,0.75)';
    ctx.fillText(f.text, f.x - camX + 1, f.y - camY + 1);
    ctx.fillStyle = f.colour;
    ctx.fillText(f.text, f.x - camX, f.y - camY);
  }
  ctx.globalAlpha = 1;
  drawDangerArrows(ctx, world, camX, camY);

  // Vignette.
  const grad = ctx.createRadialGradient(VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.42, VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.85);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.32)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // Hurt flash at the screen edge.
  if (world.player.hurtT > 0) {
    ctx.fillStyle = `rgba(200,40,30,${world.player.hurtT * 0.35})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
  return { camX, camY };
}
