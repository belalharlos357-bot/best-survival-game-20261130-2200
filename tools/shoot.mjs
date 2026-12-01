// Screenshot capture for SPOREWOOD: serves game/, renders each ?shot= scene in
// headless Chromium (a real browser render of the game's own code), converts to
// JPEG under the 256 KiB gate cap, and verifies size + dimensions.
// Usage: node tools/shoot.mjs [chrome-binary]

import { execFileSync, spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = join(here, '..');
const gameRoot = join(repoRoot, 'game');
const shotsDir = join(repoRoot, 'screenshots');
const chrome = process.argv[2] || process.env.CHROME_BIN;
if (!chrome) {
  console.error('pass the chrome-headless-shell binary path as argv[2] or CHROME_BIN');
  process.exit(1);
}
const port = 8137;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };

const server = createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://localhost:${port}`);
  const rel = normalize(url.pathname === '/' ? '/index.html' : url.pathname).replace(/^(\.\.[/\\])+/, '');
  try {
    const body = await readFile(join(gameRoot, rel));
    res.writeHead(200, { 'content-type': types[extname(rel)] || 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end('not found');
  }
});
await new Promise((resolve) => server.listen(port, resolve));

const shots = JSON.parse(readFileSync(join(repoRoot, 'shots.json'), 'utf8'));
const CAP = 262144;

function runChrome(url, pngPath) {
  return new Promise((resolve, reject) => {
    const child = spawn(chrome, [
      '--headless', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
      '--window-size=1280,720', '--force-device-scale-factor=1',
      '--virtual-time-budget=6000',
      `--screenshot=${pngPath}`,
      url,
    ], { stdio: ['ignore', 'pipe', 'pipe'] });
    let err = '';
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`chrome exit ${code}: ${err.slice(-400)}`))));
  });
}

function jpegDims(path) {
  const out = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', path], { encoding: 'utf8' });
  const [w, h] = out.trim().split(',').map(Number);
  return { w, h };
}

for (const shot of shots) {
  const pngPath = join(shotsDir, shot.name.replace(/\.jpg$/, '.png'));
  const jpgPath = join(shotsDir, shot.name);
  const url = `http://localhost:${port}/${shot.query}`;
  await runChrome(url, pngPath);
  let quality = 88;
  for (;;) {
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', pngPath, '-q:v', String(Math.round((100 - quality) / 3.2) + 2), jpgPath]);
    const size = (await stat(jpgPath)).size;
    if (size <= CAP || quality <= 55) {
      const { w, h } = jpegDims(jpgPath);
      console.log(`${shot.name}: ${size} bytes, ${w}x${h}, q=${quality}${size <= CAP ? '' : ' OVER CAP'}`);
      break;
    }
    quality -= 9;
  }
  execFileSync('rm', [pngPath]);
}
server.close();
console.log('screenshots done');
