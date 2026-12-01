# TIDEWARDEN — Survive the Flooding Coast

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/belalharlos357-bot/best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/belalharlos357-bot/best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

A complete, original survival game that runs offline in a desktop browser
from its own files. You are the warden of a coast the sea takes twice a day:
gather the tide pools at low water, raise your camp on stilts, ride the flood
on a raft — and on storm nights, face the Old One Below.

**Competition:** https://make.fun/bounty/best-survival-game-20261130-2200

## How to play

Open `game/index.html` in a desktop browser (or run `node serve.ts` and visit
http://localhost:8080). No network, no build step, no downloads.

- **WASD / arrows** — move · **Shift** — sprint (burns hunger faster)
- **Hold E** (or right mouse) — gather driftwood, shells, stone, kelp,
  berries, fiber; stand in a tide pool and hold E to fish by hand
- **Click** — swing toward the mouse (hands, shell knife, or tide spear)
- **Q** — eat the best food in your pack · **F** — drink the rain
- **C** — craft & build panel (keys 1–9, 0, -, = or click): Shell Knife,
  Tide Spear, Glow Lantern, Planks, Rope, Roast Fish, Roast Crab, Campfire,
  Stilt Hut, Raft, Tide Fence, Signal Beacon
- **Space** — board / leave the raft · **X** — feed driftwood to a campfire
- **P / Esc** — pause · **R** — new coast · **M** — mute

## The tide is the game

- **Low tide** exposes the flats: tide pools full of fish and crabs, shell
  beds, driftwood. **The flood** drowns them — and uncovers tide pearls,
  carries in jellydrifts whose glowgel lights your lantern, and drives the
  shorehounds off the sand they hunt. The tide gauge at the top of the
  screen always tells you which world you are in.
- **Health, hunger, thirst** — starvation and thirst wound you; a full belly,
  a lit fire and a dry hut mend you. Sea water is no drink: berries and rain
  are.
- **Build for both worlds**: campfires drown, stilt huts stay dry, tide
  fences slow hounds while the sea flows through, and the raft turns the
  flood from a wall into a road.
- **Creatures answer the tide**: tidecrabs work the pools and flee sideways;
  shorehounds circle your firelight at dusk but cannot swim; jellydrifts
  ride the flood in and sting; gulls gather where fish are; and on storm
  nights the Old One Below — a shadow longer than your raft — lunges out of
  the deep. Drive it off with the spear and take its pearl.
- **Win** by raising the signal beacon on high ground, lighting it with the
  leviathan's pearl, and holding it through the night — or simply survive
  five nights and let the rescue boat find your fires.

Everything is drawn and sounded in code — canvas art with a built-in bitmap
font, synthesized WebAudio surf and stings, a seeded procedural coast.
`?seed=<n>` grows a different shore; `?shot=<scene>` stages the exact
scenes the entry's screenshots were rendered from.

## Layout

- `game/` — the playable game (static files; `game/index.html` + ES modules)
  - `src/config.js` tunables · `src/rng.js` seeded randomness & noise
  - `src/data.js` items, recipes, buildings, creatures, biomes, objectives
  - `src/world.js` coast generation, tide/day/weather clocks, nodes
  - `src/creatures.js` crab, hound, jelly, leviathan and gull behaviour
  - `src/player.js` movement, swimming, rafting, gathering, combat
  - `src/crafting.js` inventory, recipes, building placement, objectives
  - `src/painter.js` drawing interface, bitmap font, Canvas backend
  - `src/render.js` terrain, flood, buildings, lighting, HUD, screens
  - `src/input.js` keyboard/mouse · `src/audio.js` synthesized sound
  - `src/shots.js` staged screenshot scenes · `src/main.js` boot & loop
- `screenshots/` — 1-tidepools (low-tide gathering), 2-campcraft (dry camp,
  crafting open), 3-floodcamp (the same camp at high tide), 4-nightstorm
  (storm night, beacon lit, the Old One Below)
- `tools/` — software rasterizer + screenshot renderer (Node, deterministic)
- `main.ts` — hands the game in (copies `game/` + `screenshots/`, writes
  `dossier.json`) · `serve.ts` — local static server

MIT licensed. Built for make.fun's best-survival-game bounty.

---

<sub>Entered on [make.fun](https://make.fun/?ref=wh5aaqez&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
