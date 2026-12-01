// Software rasterizer implementing the game's painter interface, so the
// entry's screenshots are real renders of the game's own render code,
// produced deterministically in Node with no browser involved.

import { parseColor, drawText } from '../game/src/painter.js';

export class RasterPainter {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.pixels = new Uint8ClampedArray(width * height * 4);
  }

  _blend(x, y, c, alpha) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const a = c.a * alpha;
    if (a <= 0) return;
    const i = (y * this.width + x) * 4;
    if (a >= 1) {
      this.pixels[i] = c.r;
      this.pixels[i + 1] = c.g;
      this.pixels[i + 2] = c.b;
      this.pixels[i + 3] = 255;
    } else {
      this.pixels[i] = c.r * a + this.pixels[i] * (1 - a);
      this.pixels[i + 1] = c.g * a + this.pixels[i + 1] * (1 - a);
      this.pixels[i + 2] = c.b * a + this.pixels[i + 2] * (1 - a);
      this.pixels[i + 3] = 255;
    }
  }

  clear(color) {
    const c = parseColor(color);
    for (let i = 0; i < this.pixels.length; i += 4) {
      this.pixels[i] = c.r;
      this.pixels[i + 1] = c.g;
      this.pixels[i + 2] = c.b;
      this.pixels[i + 3] = 255;
    }
  }

  rect(x, y, w, h, color, alpha = 1) {
    const c = parseColor(color);
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.width - 1, Math.ceil(x + w) - 1);
    const y1 = Math.min(this.height - 1, Math.ceil(y + h) - 1);
    for (let yy = y0; yy <= y1; yy++) {
      for (let xx = x0; xx <= x1; xx++) this._blend(xx, yy, c, alpha);
    }
  }

  circle(x, y, r, color, alpha = 1) {
    this.ellipse(x, y, r, r, color, alpha);
  }

  ellipse(x, y, rx, ry, color, alpha = 1) {
    const c = parseColor(color);
    const x0 = Math.max(0, Math.floor(x - rx));
    const x1 = Math.min(this.width - 1, Math.ceil(x + rx));
    const y0 = Math.max(0, Math.floor(y - ry));
    const y1 = Math.min(this.height - 1, Math.ceil(y + ry));
    for (let yy = y0; yy <= y1; yy++) {
      for (let xx = x0; xx <= x1; xx++) {
        const dx = (xx + 0.5 - x) / rx;
        const dy = (yy + 0.5 - y) / ry;
        if (dx * dx + dy * dy <= 1) this._blend(xx, yy, c, alpha);
      }
    }
  }

  polygon(points, color, alpha = 1) {
    if (points.length < 3) return;
    const c = parseColor(color);
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [, py] of points) { minY = Math.min(minY, py); maxY = Math.max(maxY, py); }
    const y0 = Math.max(0, Math.floor(minY));
    const y1 = Math.min(this.height - 1, Math.ceil(maxY));
    const n = points.length;
    for (let yy = y0; yy <= y1; yy++) {
      const scanY = yy + 0.5;
      const nodes = [];
      for (let i = 0; i < n; i++) {
        const [x1, y1p] = points[i];
        const [x2, y2p] = points[(i + 1) % n];
        if ((y1p <= scanY && y2p > scanY) || (y2p <= scanY && y1p > scanY)) {
          nodes.push(x1 + ((scanY - y1p) / (y2p - y1p)) * (x2 - x1));
        }
      }
      nodes.sort((a, b) => a - b);
      for (let i = 0; i + 1 < nodes.length; i += 2) {
        const xa = Math.max(0, Math.floor(nodes[i]));
        const xb = Math.min(this.width - 1, Math.ceil(nodes[i + 1]));
        for (let xx = xa; xx <= xb; xx++) this._blend(xx, yy, c, alpha);
      }
    }
  }

  line(x1, y1, x2, y2, color, width = 2, alpha = 1) {
    const c = parseColor(color);
    const r = width / 2;
    const minX = Math.max(0, Math.floor(Math.min(x1, x2) - r - 1));
    const maxX = Math.min(this.width - 1, Math.ceil(Math.max(x1, x2) + r + 1));
    const minY = Math.max(0, Math.floor(Math.min(y1, y2) - r - 1));
    const maxY = Math.min(this.height - 1, Math.ceil(Math.max(y1, y2) + r + 1));
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len2 = dx * dx + dy * dy || 1;
    for (let yy = minY; yy <= maxY; yy++) {
      for (let xx = minX; xx <= maxX; xx++) {
        const px = xx + 0.5;
        const py = yy + 0.5;
        let t = ((px - x1) * dx + (py - y1) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        const ddx = px - (x1 + t * dx);
        const ddy = py - (y1 + t * dy);
        if (ddx * ddx + ddy * ddy <= r * r) this._blend(xx, yy, c, alpha);
      }
    }
  }

  ring(x, y, r, color, width = 2, alpha = 1) {
    const c = parseColor(color);
    const outer = r + width / 2;
    const inner = r - width / 2;
    const x0 = Math.max(0, Math.floor(x - outer));
    const x1 = Math.min(this.width - 1, Math.ceil(x + outer));
    const y0 = Math.max(0, Math.floor(y - outer));
    const y1 = Math.min(this.height - 1, Math.ceil(y + outer));
    for (let yy = y0; yy <= y1; yy++) {
      for (let xx = x0; xx <= x1; xx++) {
        const d = Math.hypot(xx + 0.5 - x, yy + 0.5 - y);
        if (d >= inner && d <= outer) this._blend(xx, yy, c, alpha);
      }
    }
  }

  vGradient(x, y, w, h, top, bottom, alpha = 1) {
    const ct = parseColor(top);
    const cb = parseColor(bottom);
    for (let yy = Math.max(0, Math.floor(y)); yy < Math.min(this.height, y + h); yy++) {
      const t = (yy - y) / Math.max(1, h);
      const c = {
        r: ct.r + (cb.r - ct.r) * t,
        g: ct.g + (cb.g - ct.g) * t,
        b: ct.b + (cb.b - ct.b) * t,
        a: ct.a + (cb.a - ct.a) * t,
      };
      const x0 = Math.max(0, Math.floor(x));
      const x1 = Math.min(this.width - 1, Math.ceil(x + w) - 1);
      for (let xx = x0; xx <= x1; xx++) this._blend(xx, yy, c, alpha);
    }
  }

  text(str, x, y, scale, color, align = 'left') {
    drawText(this, str, x, y, scale, color, align);
  }

  lightPass(lights, darkness, tint = '#0a1a33') {
    if (darkness <= 0.01) return;
    const tc = parseColor(tint);
    const a = Math.min(0.86, darkness);
    for (let i = 0; i < this.pixels.length; i += 4) {
      this.pixels[i] = tc.r * a + this.pixels[i] * (1 - a);
      this.pixels[i + 1] = tc.g * a + this.pixels[i + 1] * (1 - a);
      this.pixels[i + 2] = tc.b * a + this.pixels[i + 2] * (1 - a);
    }
    for (const L of lights) {
      const lc = parseColor(L.color || '#ffb45e');
      const strength = (L.strength ?? 0.5) * Math.min(1, darkness + 0.25);
      const x0 = Math.max(0, Math.floor(L.x - L.r));
      const x1 = Math.min(this.width - 1, Math.ceil(L.x + L.r));
      const y0 = Math.max(0, Math.floor(L.y - L.r));
      const y1 = Math.min(this.height - 1, Math.ceil(L.y + L.r));
      for (let yy = y0; yy <= y1; yy++) {
        for (let xx = x0; xx <= x1; xx++) {
          const d = Math.hypot(xx + 0.5 - L.x, yy + 0.5 - L.y) / L.r;
          if (d >= 1) continue;
          const fall = (1 - d) * (1 - d) * strength;
          const i = (yy * this.width + xx) * 4;
          this.pixels[i] = Math.min(255, this.pixels[i] + lc.r * fall);
          this.pixels[i + 1] = Math.min(255, this.pixels[i + 1] + lc.g * fall);
          this.pixels[i + 2] = Math.min(255, this.pixels[i + 2] + lc.b * fall);
        }
      }
    }
  }
}
