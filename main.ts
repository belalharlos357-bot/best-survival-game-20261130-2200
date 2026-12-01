// SPOREWOOD's hand-in program (Node 22, standard library only).
//
// It copies this repository's game/ and screenshots/ into the output directory
// (/output in the grader, $MAKEFUN_OUTPUT_DIR locally) and writes dossier.json
// with the vendored make.fun library — the summary the judge reads. Run it
// locally with:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps: they shape the dossier bytes and refuse what the scorer
// would refuse (more than 4 screenshots or one over 256 KiB; more than 993
// files in game/, 48 MiB of game files, or a path over 1,000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  const shots = ['1-night.jpg', '2-day.jpg', '3-rain.jpg', '4-title.jpg']
    .filter((name) => existsSync(join(out, 'screenshots', name)))
    .map((name) => `${name} (${statSync(join(out, 'screenshots', name)).size} bytes)`);
  console.log(`SPOREWOOD handed in: dossier.json ${dossier.length} bytes; screenshots: ${shots.join(', ')}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  console.error('Check the caps: game/ at most 993 entries and 48 MiB, screenshots/ 3-4 images of at most 256 KiB each.');
  process.exitCode = 1;
}
