// SPOREWOOD entry point: boots the world, runs the fixed-step loop, routes
// input to the simulation and the UI (craft panel, placement, pause, screens),
// and renders each frame. With ?shot=<scene>&seed=<n> it stages one
// deterministic frame instead — that is how the entry's screenshots are taken.

import { STEP, VIEW } from './config.js';
import { RECIPES } from './crafting.js';
import { makeInput } from './input.js';
import { isMuted, playEvent, setMuted, unlockAudio } from './audio.js';
import { craftPanelLayout, drawGameOverScreen, drawHud, drawPauseScreen, drawTitleScreen, drawWinScreen } from './hud.js';
import { drawPlacementGhost, drawWorld } from './render.js';
import { stageShot } from './shots.js';
import { canPlace, continueEndless, createWorld, craftToolOrMeal, placeStructure, scoreOf, stepWorld } from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = parseInt(params.get('seed') || '7', 10) || 7;
const shotName = params.get('shot');

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  canvas.style.width = `${Math.floor(VIEW.width * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW.height * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

function loadBest() {
  try {
    const raw = localStorage.getItem('sporewood-best');
    if (raw) return JSON.parse(raw);
  } catch { /* storage unavailable: play without a record */ }
  return { nights: 0, score: 0 };
}

function saveBest(world) {
  const best = loadBest();
  const score = scoreOf(world);
  if (world.nightsSurvived > best.nights || score > best.score) {
    try {
      localStorage.setItem('sporewood-best', JSON.stringify({
        nights: Math.max(best.nights, world.nightsSurvived),
        score: Math.max(best.score, score),
      }));
    } catch { /* ignore */ }
  }
}

function drawFrame(world, screen, ui, best) {
  const { camX, camY } = drawWorld(ctx, world);
  if (ui.placing) {
    const valid = canPlace(world, ui.placing, ui.aimX, ui.aimY);
    drawPlacementGhost(ctx, world, ui.placing, ui.aimX, ui.aimY, valid, camX, camY);
  }
  if (screen !== 'title') drawHud(ctx, world, ui);
  if (screen === 'title') drawTitleScreen(ctx, world, best);
  else if (screen === 'pause') drawPauseScreen(ctx);
  else if (screen === 'over') drawGameOverScreen(ctx, world);
  else if (screen === 'won') drawWinScreen(ctx, world);
}

if (shotName) {
  // Screenshot mode: stage the scene, draw it, flag readiness for the capture tool.
  const world = createWorld(seed);
  const staged = stageShot(shotName, world);
  const ui = { craftOpen: staged.craftOpen, placing: staged.placing, hoverIndex: 2, aimX: world.player.x, aimY: world.player.y };
  drawFrame(world, staged.screen, ui, { nights: 0, score: 0 });
  requestAnimationFrame(() => {
    drawFrame(world, staged.screen, ui, { nights: 0, score: 0 });
    window.__shotReady = true;
  });
} else {
  const input = makeInput(canvas);
  let world = createWorld(seed);
  let screen = 'title';
  let best = loadBest();
  const ui = { craftOpen: false, placing: null, hoverIndex: -1, aimX: 0, aimY: 0 };
  let accumulator = 0;
  let lastTime = performance.now();

  function newRun() {
    saveBest(world);
    world = createWorld((Math.random() * 1e9) | 0);
    screen = 'play';
    ui.craftOpen = false;
    ui.placing = null;
    best = loadBest();
  }

  function chooseRecipe(index) {
    const recipe = RECIPES[index];
    if (!recipe) return;
    if (recipe.kind === 'build') {
      ui.placing = recipe.id;
      ui.craftOpen = false;
    } else if (craftToolOrMeal(world, recipe.id)) {
      // crafted; panel stays open for the next choice
    }
  }

  function handleUiClick() {
    const mx = input.state.mouseX;
    const my = input.state.mouseY;
    if (ui.craftOpen) {
      const rows = craftPanelLayout(world);
      const hit = rows.findIndex((r) => mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h);
      if (hit >= 0) {
        chooseRecipe(hit);
        return true; // the click was UI, not an attack
      }
    }
    if (ui.placing) {
      if (placeStructure(world, ui.placing, ui.aimX, ui.aimY)) {
        ui.placing = null;
      }
      return true;
    }
    return false;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min(0.25, (now - lastTime) / 1000);
    lastTime = now;

    if (input.take('muteToggled')) setMuted(!isMuted());
    if (input.take('pauseToggled')) {
      if (screen === 'play') screen = 'pause';
      else if (screen === 'pause') screen = 'play';
      else if (ui.placing) ui.placing = null;
    }
    if (input.take('restartQueued') && screen !== 'title') newRun();
    if (input.take('craftToggled') && screen === 'play') ui.craftOpen = !ui.craftOpen;
    const choice = input.take('craftChoice');
    if (choice >= 0 && screen === 'play' && ui.craftOpen) chooseRecipe(choice);

    const confirmed = input.take('confirmQueued');
    if (confirmed) unlockAudio();
    if (screen === 'title' && confirmed) newRun();
    else if (screen === 'over' && confirmed) newRun();
    else if (screen === 'won' && confirmed) {
      continueEndless(world);
      screen = 'play';
    }

    // Craft-panel hover.
    ui.hoverIndex = -1;
    if (ui.craftOpen && screen === 'play') {
      const rows = craftPanelLayout(world);
      ui.hoverIndex = rows.findIndex((r) => input.state.mouseX >= r.x && input.state.mouseX <= r.x + r.w && input.state.mouseY >= r.y && input.state.mouseY <= r.y + r.h);
    }

    if (screen === 'play' || screen === 'title') {
      accumulator += elapsed;
      while (accumulator >= STEP) {
        accumulator -= STEP;
        const tick = input.read(world);
        ui.aimX = tick.aimX;
        ui.aimY = tick.aimY;
        if (screen === 'title') {
          tick.moveX = 0; tick.moveY = 0; tick.attack = false; tick.gather = false; tick.eat = false;
        } else if (confirmed && handleUiClick()) {
          tick.attack = false;
        }
        stepWorld(world, tick, STEP);
        for (const event of world.events) playEvent(event);
        world.events.length = 0;
        if (world.over === 'dead' && screen === 'play') { screen = 'over'; saveBest(world); best = loadBest(); }
        if (world.over === 'won' && screen === 'play') { screen = 'won'; saveBest(world); best = loadBest(); }
      }
    } else {
      input.read(world); // keep aim fresh while paused / on end screens
    }

    drawFrame(world, screen, ui, best);
  }
  requestAnimationFrame(frame);
}
