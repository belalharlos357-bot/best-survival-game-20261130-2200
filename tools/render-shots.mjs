// Render the entry's four screenshots from the game's own code.
// Run: node tools/render-shots.mjs   (writes ../screenshots/*.png)
// Deterministic: seeded scenes, fixed clocks, software rasterizer.

import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { RasterPainter } from './raster.js';
import { renderScene } from '../game/src/render.js';
import { SCENES } from '../game/src/shots.js';
import { VIEW } from '../game/src/config.js';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, '..', 'screenshots');
mkdirSync(outDir, { recursive: true });

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePNG(painter) {
  const { width, height, pixels } = painter;
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0; // filter: none
    raw.set(pixels.subarray(y * width * 4, (y + 1) * width * 4), rowStart + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const scene of SCENES) {
  const { state, view } = scene.build();
  const painter = new RasterPainter(VIEW.width, VIEW.height);
  renderScene(painter, state, view);
  const png = encodePNG(painter);
  const path = join(outDir, `${scene.name}.png`);
  writeFileSync(path, png);
  console.log(`${scene.name}.png  ${VIEW.width}x${VIEW.height}  ${(png.length / 1024).toFixed(1)} KiB`);
}
