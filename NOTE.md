# SPOREWOOD — build note (best-survival-game-20261130-2200)

Deadline 2026-12-01T22:00:00Z (Dec 2 06:00 CST). $100 pot, 50 paid places.
Blind rounds: the judge sees a contact sheet of the 4 screenshots (cover =
first by name, fitted 768×480, others small beneath) plus a short source
outline (file paths + first declarations). Screenshots dominate the verdict.

## Kit rules that shaped the build

- Static files under `game/`, no build step, zero network requests; every
  reference a `data:` URI or a file inside `game/`.
- `main.ts` (Node 22, stdlib only) copies `game/` + `screenshots/` to `/output`
  and writes `dossier.json` via the kit's `buildDossier` (vendor/makefun-game.ts
  unchanged). Runs twice — byte-identical output verified.
- Screenshots: 3–4 PNG/JPEG, ≤256 KiB, long side ≤1280, short side ≥480.
  Ours: 4 JPEGs at 1280×720, 59–91 KiB.
- Judge criteria, in order: (1) complete survival game shown in screenshots —
  character on a world with day and night, health + hunger readouts, small
  inventory, something gathered and something built, a threat on screen;
  (2) fun/depth — gather→craft→answers danger, day-night rhythm, resource
  trade-offs; (3) feel/polish; (4) look/originality — weather, light, mood,
  distinct creatures, HUD in the world's art; (5) structure — one clear job
  per file, named for what they do.
- Final heat seats: top 200 on the dev board. Dev judging is against 4 house
  games + 3 rungs; the starter is house game #2.

## Field study (8,452 entries, titles sampled from the detail JSON)

The field is saturated with one formula: "Emberfall / Emberwild / Ember-… —
survive the night: gather by day, craft fire + walls, wolves at night"
(Emberfall alone appears dozens of times; wolves + firelight is the modal
threat). Against criterion 4 (originality) that is a crowded lane, so
SPOREWOOD keeps the proven survival loop but changes the skin, palette and
creatures: a bioluminescent fungal wood (teal/violet glow vs warm firelight),
Thornbacks (spined boar-beasts that circle light and lunge) and Wisps
(warmth-drinking cold lights that fly over walls) instead of wolves, Glowhares
as prey, spore rain as weather, and a third meter — warmth — so fire is a
resource decision (burn timber for warmth/safety vs save it for walls), which
is criterion 2's "spend one resource to save another" made literal. Sprinting
also spends hunger. Names, art and sounds are all original; nothing copies a
commercial game.

## The game

- World 2600×1800, seeded procedural placement (glowcap trees, crystal rocks,
  sporecap bushes, brambles, glowcap clusters, a pond, 520 decor pieces).
- Cycle: dawn 18s / day 120s / dusk 22s / night 95s. Win at 7 nights, then
  endless. Night spawns scale with the day; rain rolls at dawn (40%).
- Gather (hold E): 5 node types, regrowth (rain boosts mushrooms), axe doubles
  speed. Craft: Shard Axe, Thorn Spear, Campfire (fuel-burning light/safety),
  Glow Lantern (permanent weak light), Bramble Wall (blocks + gets chewed),
  Lean-to (faster mending), Roast Meal (cooked at fire).
- Combat: mouse-aimed spear arc with knockback, hit particles, hurt flash,
  invulnerability window; off-screen danger arrows + minimap (criterion 3:
  danger reads before it arrives). Camera leads toward the aim point.
- Presentation: canvas-drawn sprites with shadows and walk cycles, dynamic
  night lighting (punched light holes + warm overlay), dawn/dusk washes, rain
  streaks/splashes, particles, floating pickup text, synthesized WebAudio SFX
  + ambient pad, HUD in the world's palette (bars, sun/moon dial with 7 night
  pips, hotbar with icons/counts, craft panel with costs/blockers, context
  hints, toasts, minimap).
- Screens: title (live world behind), pause, game over (stats + score),
  victory (endless or new run). Best score in localStorage (guarded).

Screenshots (real Chromium renders of `?shot=` staged scenes, played forward
through the sim by scripted foragers — same technique as the kit starter):
1. `1-night.jpg` (cover) — Night 3: forager by campfire + lantern + walls +
   lean-to, Thornback lunging at the light's edge, Wisp approaching, all three
   bars, full hotbar, "+1 Glowshard". Every criterion-1 element in one frame.
2. `2-day.jpg` — Day 1: mid-chop ("+1 Timber", gather bar, prompt ring),
   craft panel open with costs, Glowhare nearby.
3. `3-rain.jpg` — Dusk spore-rain: spear mid-swing vs a wounded Thornback
   (health bar showing), warmth draining, campfire behind.
4. `4-title.jpg` — title screen over the dawn wood.

## Verification (all run 2026-12-01 ~20:40–20:50 CST)

- Headless sim (node, world.js + shots.js): all 4 scenes stage cleanly; a bot
  played 300 s — built a campfire at t=13 s, crafted axe + spear, gathered
  874, 2 kills, survived night 1, hp 100 at t=300. No errors.
- `main.ts` run twice → identical `dossier.json` sha256
  (3d08a471…), `diff -r` clean. Dossier 476,140 bytes (cap 1.5 MiB); source
  text 110,491 chars (cap 163,840) — all 12 source files fit whole.
- References scan: no http/https/fetch/bare imports in `game/`; all 11 JS
  modules parse as ES modules (`node --check` on .mjs copies).
- Browser smoke test: headless Chromium, normal mode — title screen renders,
  loop runs, no blocking errors. Shot-mode renders are the shipped screenshots.
- Gate numbers: game/ = 12 files, 109,739 bytes (caps 993 / 48 MiB);
  index.html 644 bytes; screenshots 1280×720, 59,561–91,050 bytes (cap 262,144).

## For the top-level submitter

- Repo layout is submission-ready: `main.ts`, `serve.ts`, `vendor/makefun-game.ts`
  (kit copy, unchanged), `game/`, `screenshots/`, `LICENSE` (MIT, kit copy),
  `README.md`, `shots.json`, `tools/shoot.mjs`, this note. Add
  `.makefun/owner.json` and the README badges per the standing recipe.
- Transcript gate: all game source + main.ts were written in this subagent
  session (a36ddfe7-0607-4d8c-aeb2-d6ee74822bc1); input.js, config.js,
  shots.js, hud.js, render.js, crafting.js and main.js each took a second
  write/edit (thinking_revised). Copied-in files are only the kit's own
  (vendor/makefun-game.ts, LICENSE) — excluded from counted lines. Bundle this
  session + the parent session.
- Regenerate screenshots if needed: `node tools/shoot.mjs <chrome-headless-shell>`.
- Honest odds: 8,452 entries, top-200 dev seats, 50 paid. The cover shot
  carries every criterion-1 element and the theme is visibly distinct from the
  Emberfall/wolf lane; depth (warmth economy, fuel, two creature types with
  different counters) is real. Still a lottery against 8.4k entries — submit
  early enough for the dev grade + house games to rate it before the deadline.
