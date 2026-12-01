// TIDEWARDEN boot and game loop: title, play, pause, death and rescue.
// Fixed-timestep simulation so the browser and the screenshot renderer
// step the world the same way.

import { VIEW } from './config.js';
import { CanvasPainter } from './painter.js';
import { createWorld, findSpawn, updateClocks, updateNodesAndBuildings, updateParticles } from './world.js';
import { createPlayer, updatePlayer } from './player.js';
import { spawnCreatures, updateCreatures } from './creatures.js';
import { craft, placeBuilding, placementProblem } from './crafting.js';
import { renderScene, cameraFor } from './render.js';
import { createInput } from './input.js';
import { buildScene } from './shots.js';
import { RECIPES } from './data.js';
import { initAudio, sfx, toggleMute, setSurfLevel } from './audio.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');
const painter = new CanvasPainter(ctx, VIEW.width, VIEW.height);
const input = createInput(canvas);

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
let seed = parseInt(params.get('seed') ?? '7', 10) || 7;

let state = null;
let screen = 'title';
let paused = false;
let craftOpen = false;
let craftCursor = 0;
let placing = null;
let lastStats = { gathered: 0, crafted: 0, kills: 0, health: 100, attackAt: -1 };
let gullTimer = 8;
let thunderWas = false;

function newGame(newSeed) {
  seed = newSeed;
  state = createWorld(seed);
  state.player = createPlayer(state, findSpawn(state));
  spawnCreatures(state);
  screen = 'title';
  paused = false;
  craftOpen = false;
  placing = null;
  lastStats = { gathered: 0, crafted: 0, kills: 0, health: 100, attackAt: -1 };
}

function startPlay() {
  initAudio();
  screen = 'play';
}

function handleCraftInput(inp, camera) {
  if (inp.craftToggle) {
    craftOpen = !craftOpen;
    if (!craftOpen) placing = null;
  }
  if (craftOpen && inp.craftKey !== null && inp.craftKey !== undefined) {
    craftCursor = inp.craftKey;
    chooseRecipe(RECIPES[inp.craftKey]);
  }
  if (craftOpen && inp.clicked) {
    const w = 392;
    const x0 = VIEW.width - w - 14;
    const y0 = 100;
    const rowH = 25;
    const mx = inp.mouseX;
    const my = inp.mouseY;
    if (mx >= x0 && mx <= x0 + w && my >= y0 + 34) {
      const idx = Math.floor((my - y0 - 34) / rowH);
      if (idx >= 0 && idx < RECIPES.length) {
        craftCursor = idx;
        chooseRecipe(RECIPES[idx]);
        inp.clicked = false;
      }
    }
  }
  if (placing) {
    if (inp.cancel) placing = null;
    else if (inp.clicked) {
      const wx = inp.mouseX + camera.x;
      const wy = inp.mouseY + camera.y;
      if (placeBuilding(state, placing, wx, wy)) {
        sfx.build();
        placing = null;
        craftOpen = false;
      }
      inp.clicked = false;
    }
  }
}

function chooseRecipe(recipe) {
  if (!recipe) return;
  const toPlace = craft(state, recipe.id);
  if (toPlace) {
    placing = toPlace;
  } else if (state.stats.crafted > lastStats.crafted) {
    sfx.craft();
  }
}

function playSounds(dt) {
  const s = state.stats;
  if (s.gathered > lastStats.gathered) sfx.gather();
  if (s.kills > lastStats.kills) sfx.hit();
  if (state.player.health < lastStats.health - 0.5) sfx.hurt();
  if ((state.lastAttackAt ?? -1) > lastStats.attackAt) sfx.swing();
  lastStats = { gathered: s.gathered, crafted: s.crafted, kills: s.kills, health: state.player.health, attackAt: state.lastAttackAt ?? -1 };
  setSurfLevel(state.tideLevel);
  gullTimer -= dt;
  if (gullTimer <= 0) {
    gullTimer = 7 + Math.random() * 9;
    if (state.dayPhase > 0.3 && state.dayPhase < 0.68) sfx.gull();
  }
  const thunderNow = state.weather === 'storm' && state.lightning > 0.85;
  if (thunderNow && !thunderWas) sfx.thunder();
  thunderWas = thunderNow;
  if (state.flags.won && screen === 'play') { sfx.win(); screen = 'ended'; }
  if (state.flags.dead && screen === 'play') { sfx.lose(); screen = 'ended'; }
}

function frame() {
  const camera = state ? cameraFor(state) : { x: 0, y: 0 };
  const inp = input.poll(camera);

  if (inp.muteToggle) toggleMute();
  if (inp.restart && screen !== 'title') newGame(seed + 1);

  if (screen === 'title') {
    if (inp.confirm || inp.clicked) startPlay();
    renderScene(painter, state, { screen: 'title' });
    requestAnimationFrame(frame);
    return;
  }

  if (inp.pauseToggle && !placing) paused = !paused;
  if (inp.cancel && placing) placing = null;

  const view = { camera, craftOpen, craftCursor, placing, paused };
  if (placing) {
    view.mouseWorld = { x: inp.mouseX + camera.x, y: inp.mouseY + camera.y };
    view.placementProblem = placementProblem(state, placing, view.mouseWorld.x, view.mouseWorld.y);
  }

  if (!paused && screen === 'play') {
    handleCraftInput(inp, camera);
    const dt = 1 / 60;
    updateClocks(state, dt);
    updatePlayer(state, inp, dt);
    updateCreatures(state, dt);
    updateNodesAndBuildings(state, dt);
    updateParticles(state, dt);
    playSounds(dt);
    view.craftOpen = craftOpen;
    view.placing = placing;
    if (placing) {
      view.mouseWorld = { x: inp.mouseX + camera.x, y: inp.mouseY + camera.y };
      view.placementProblem = placementProblem(state, placing, view.mouseWorld.x, view.mouseWorld.y);
    }
  }

  renderScene(painter, state, view);
  requestAnimationFrame(frame);
}

if (shotName) {
  const { state: shotState, view } = buildScene(shotName);
  renderScene(painter, shotState, view);
} else {
  newGame(seed);
  requestAnimationFrame(frame);
}
