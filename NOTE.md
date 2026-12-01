# TIDEWARDEN — build note

Entry for make.fun `best-survival-game-20261130-2200` (best survival game,
$100 pot, 50 paid). Built fresh to replace the SPOREWOOD entry (blind round 3:
rank 645/7488, outside the top-200 final-heat cut).

## Differentiator

**Tide survival.** The coast floods and drains on a 180-second tide clock.
Low tide exposes tide pools, shell beds and driftwood; the flood drowns the
flats, uncovers tide pearls, carries in stinging jellydrifts, and drives the
land predators off ground they cannot swim. The same camp reads two ways in
the contact sheet: dry at low water (screenshot 2), standing on stilts in
the flood with its fire drowned (screenshot 3). Every system answers the
tide: stilt huts and tide fences are flood-proof, campfires are not, the
raft turns the flood into a road, and the win condition — light a signal
beacon with the storm-night leviathan's pearl and hold it until dawn — can
only be reached by playing both halves of the cycle.

## Systems

- Seeded procedural coast (heightmap: open sea, shallows, tide flats with
  standing pools, beach, dune meadow, high ground) — `?seed=<n>` regrows it
- Tide clock + day/night cycle + weather (clear / rain / storm; storms raise
  the flood and bring lightning)
- Health, hunger, thirst; sprinting, swimming, deep-water cold, rain
  drinking, fire/hut regeneration
- 15 items, 3 tools, 12 recipes (craft, cook at a lit fire, build with
  placement rules: rafts need water, beacons need high ground)
- 5 buildings: campfire (burns fuel, drowns), stilt hut (flood-proof rest),
  raft (vehicle), tide fence, signal beacon
- 5 creatures with distinct tide answers: tidecrab (pool prey, flees
  sideways), shorehound (dusk land predator, circles firelight, cannot
  swim), jellydrift (flood-borne stinger, drops lantern glowgel), gull
  (ambient fish marker), the Old One Below (storm-night leviathan boss:
  circles, lunges, cracks rafts, drops the beacon pearl)
- 7-step objective chain; two win paths (beacon night, or survive 5 nights)
- HUD: vitals bars, day arc, tide gauge with trend arrow and plain-language
  flood warning, objective banner, pack hotbar with counts, coast minimap,
  craft panel with live costs, placement ghost, message banners
- Keyboard + mouse (WASD, mouse aim, hold-E gather, click attack, C craft,
  Q eat, F drink rain, Space raft, X stoke fire), pause, restart, mute
- Synthesized WebAudio: surf swell, splashes, stings, gulls, thunder
- Title, pause, death and rescue screens with run statistics

## How the screenshots were rendered

Screenshots are real renders of the game's own code. `game/src/shots.js`
builds four seeded game states with the production simulation (posed at
decisive moments: low-tide pool gathering, dry camp with the craft panel
open, the same camp flooded with the warden aboard the raft, storm night
with beacon lit and leviathan lunging). `tools/render-shots.mjs` draws them
through `game/src/render.js` using a software rasterizer
(`tools/raster.js`) that implements the same painter interface as the
browser's Canvas backend (`game/src/painter.js`, including the shared 5x7
bitmap font), then encodes PNG with `node:zlib`. The browser reproduces
the same scenes via `?shot=1-tidepools` etc. Rendering is deterministic:
seeded RNG streams, fixed clocks, no wall-clock or font dependence.

## Local verification (2026-12-02)

- `node main.ts` run twice into two output dirs: `diff -r` clean,
  sha256 of the full tree identical
  (`0133535e…` before final balance edits; re-verified identical after).
  Runtime ~0.6 s per run (grader budget 10 s).
- `dossier.json` 575 KB (cap 1.5 MiB); vendor `makefun-game.ts` copied
  byte-identical from the kit (sha256 `dc671875…` matches kit.json).
- Screenshots: 4 PNGs, each exactly 1280x480 — 33.7 / 41.8 / 35.3 /
  220.9 KiB (cap 256 KiB). Each was opened and visually checked: character,
  day and night, health/hunger/thirst readouts, inventory, gathering,
  built camp, and a threat are all on screen across the set.
- `game/index.html` references only `src/main.js`; a scan of `game/` finds
  no `http(s)://`, `fetch(`, or XHR — no network loads.
- All 13 game modules + rasterizer pass `node --check` as ES modules.
- Simulation smoke tests in Node: 4-minute random-input run (crafting,
  building, storm, leviathan spawn, rendering) with no errors; a scripted
  survival policy (gather by day, camp by the fire at night, eat, fight
  hounds) survives 3 nights, builds the stilt hut, and watches its campfire
  drown in the flood — the intended loop. Balance was tuned from these runs
  (thirst/hunger rates, hound damage, pool-fishing cooldown).
- Title and death screens render through the same pipeline without errors.

## Risks

- Screenshot 4 (storm night) is 220.9 KiB — under the 256 KiB cap but the
  closest to it; it is a committed file, so the size cannot drift.
- The leviathan reads through fin, glowing eyes, wake rings and its label;
  its body is intentionally a dark shadow under storm water.
- Browser play was verified by construction (same render/sim code paths as
  the Node tests, Canvas backend mirrors the rasterizer); no live-browser
  playtest was available in the build environment.
