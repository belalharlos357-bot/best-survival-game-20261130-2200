# SPOREWOOD — Survive the Glowmire Nights

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/belalharlos357-bot/best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/belalharlos357-bot/best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)


A complete, original survival game that runs offline in a desktop browser from
its own files. You are a forager in a bioluminescent fungal wood: gather by
day, craft light and walls, and hold the firelight against the Thornbacks at
night. Outlast seven nights to escape the wood — then keep going, if you dare.

## How to play

Open `game/index.html` in a desktop browser (or run `node serve.ts` and visit
http://localhost:8080). No network, no build step, no downloads.

- **WASD / arrows** — move · **Shift** — sprint (burns hunger faster)
- **Hold E** (or right mouse) — gather timber, shards, sporecaps, fiber, glowshards
- **Click / Space** — swing your spear (or bare hands) toward the mouse
- **Q** — eat the best food in your pack
- **C** — craft & build panel (keys 1–7 or click): Shard Axe, Thorn Spear,
  Campfire, Glow Lantern, Bramble Wall, Lean-to, Roast Meal
- **P / Esc** — pause · **R** — restart · **M** — mute

## The survival loop

- **Health, hunger, warmth** — starvation and cold both wound you; a full
  belly and a warm fire mend you. Sprinting spends hunger to buy distance.
- **Day** is for gathering and building. **Dusk** is the warning. **Night**
  brings Thornbacks that circle your firelight and lunge at its edge, and
  Wisps that drift over walls to drink your warmth — firelight drives both off.
- **Campfires burn timber** and die if unfed (rain makes them burn faster);
  lanterns never die but shine weaker. Walls stop beasts — until they chew
  through. Glowhares are prey: hunt them for meat, cook it into roast meals.
- **Spore rain** chills you and feeds the mushrooms. Survive **7 nights** to
  win; nights grow harder as the wood learns your scent.

Everything is drawn and sounded in code — canvas art, synthesized audio, a
seeded procedural world. `?seed=<n>` grows a different wood; `?shot=<scene>`
stages the deterministic scenes the entry's screenshots were taken from.

## Layout

- `game/` — the playable game (static files; `game/index.html` + ES modules)
  - `src/config.js` tunables · `src/rng.js` seeded randomness
  - `src/world.js` simulation · `src/creatures.js` beast behaviour
  - `src/crafting.js` inventory & recipes · `src/render.js` canvas art & light
  - `src/hud.js` bars, dial, hotbar, craft panel, screens
  - `src/input.js` keyboard/mouse · `src/audio.js` synthesized sound
  - `src/shots.js` staged screenshot scenes · `src/main.js` boot & loop
- `screenshots/` — 1-night (cover), 2-day, 3-rain, 4-title
- `main.ts` — hands the game in (copies `game/` + `screenshots/`, writes `dossier.json`)
- `serve.ts` — local static server · `tools/shoot.mjs` — screenshot capture

MIT licensed. Built for make.fun's best-survival-game bounty.

---

<sub>Entered on [make.fun](https://make.fun/?ref=wh5aaqez&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
