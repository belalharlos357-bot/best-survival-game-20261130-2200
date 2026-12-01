// Painter: the one drawing interface the renderer speaks.
// Two backends implement it — CanvasPainter here for the browser, and a
// software rasterizer in tools/ for deterministic screenshot renders.
// Text uses a built-in 5x7 bitmap font so both backends letter identically
// and the game needs no font files.

export function parseColor(c) {
  if (typeof c !== 'string') return { r: 255, g: 0, b: 255, a: 1 };
  if (c[0] === '#') {
    const n = parseInt(c.slice(1), 16);
    if (c.length === 7) return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: 1 };
    return { r: ((n >> 8) & 15) * 17, g: ((n >> 4) & 15) * 17, b: (n & 15) * 17, a: 1 };
  }
  const m = c.match(/rgba?\(([^)]+)\)/);
  if (m) {
    const p = m[1].split(',').map((s) => parseFloat(s));
    return { r: p[0] | 0, g: p[1] | 0, b: p[2] | 0, a: p.length > 3 ? p[3] : 1 };
  }
  return { r: 255, g: 0, b: 255, a: 1 };
}

export function mixColor(a, b, t) {
  const ca = parseColor(a);
  const cb = parseColor(b);
  const r = Math.round(ca.r + (cb.r - ca.r) * t);
  const g = Math.round(ca.g + (cb.g - ca.g) * t);
  const bl = Math.round(ca.b + (cb.b - ca.b) * t);
  return `rgb(${r},${g},${bl})`;
}

export function shade(color, f) {
  const c = parseColor(color);
  const r = Math.max(0, Math.min(255, Math.round(c.r * f)));
  const g = Math.max(0, Math.min(255, Math.round(c.g * f)));
  const b = Math.max(0, Math.min(255, Math.round(c.b * f)));
  return `rgb(${r},${g},${b})`;
}

// 5x7 bitmap glyphs, rows top to bottom, bit 4 = leftmost pixel.
const GLYPHS = {
  A: [14, 17, 17, 31, 17, 17, 17], B: [30, 17, 17, 30, 17, 17, 30],
  C: [14, 17, 16, 16, 16, 17, 14], D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31], F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 15], H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14], J: [7, 2, 2, 2, 2, 18, 12],
  K: [17, 18, 20, 24, 20, 18, 17], L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17], N: [17, 25, 21, 19, 17, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14], P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13], R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14], V: [17, 17, 17, 17, 17, 10, 4],
  W: [17, 17, 17, 21, 21, 27, 17], X: [17, 10, 4, 4, 4, 10, 17],
  Y: [17, 10, 4, 4, 4, 4, 4], Z: [31, 1, 2, 4, 8, 16, 31],
  '0': [14, 17, 19, 21, 25, 17, 14], '1': [4, 12, 4, 4, 4, 4, 14],
  '2': [14, 17, 1, 6, 8, 16, 31], '3': [31, 2, 4, 2, 1, 17, 14],
  '4': [2, 6, 10, 18, 31, 2, 2], '5': [31, 16, 30, 1, 1, 17, 14],
  '6': [6, 8, 16, 30, 17, 17, 14], '7': [31, 1, 2, 4, 8, 8, 8],
  '8': [14, 17, 17, 14, 17, 17, 14], '9': [14, 17, 17, 15, 1, 2, 12],
  ' ': [0, 0, 0, 0, 0, 0, 0], '.': [0, 0, 0, 0, 0, 12, 12],
  ',': [0, 0, 0, 0, 12, 4, 8], ':': [0, 12, 12, 0, 12, 12, 0],
  ';': [0, 12, 12, 0, 12, 4, 8], '!': [4, 4, 4, 4, 4, 0, 4],
  '?': [14, 17, 1, 6, 4, 0, 4], "'": [4, 4, 8, 0, 0, 0, 0],
  '-': [0, 0, 0, 31, 0, 0, 0], '+': [0, 4, 4, 31, 4, 4, 0],
  '/': [1, 1, 2, 4, 8, 16, 16], '%': [24, 25, 2, 4, 8, 19, 3],
  '(': [2, 4, 8, 8, 8, 4, 2], ')': [8, 4, 2, 2, 2, 4, 8],
  '<': [2, 4, 8, 16, 8, 4, 2], '>': [8, 4, 2, 1, 2, 4, 8],
  '=': [0, 0, 31, 0, 31, 0, 0], '*': [0, 21, 14, 31, 14, 21, 0],
  '#': [10, 10, 31, 10, 31, 10, 10], '"': [10, 10, 10, 0, 0, 0, 0],
  '_': [0, 0, 0, 0, 0, 0, 31], '[': [14, 8, 8, 8, 8, 8, 14],
  ']': [14, 2, 2, 2, 2, 2, 14], '&': [12, 18, 20, 8, 21, 18, 13],
  '~': [0, 0, 8, 21, 2, 0, 0], '|': [4, 4, 4, 4, 4, 4, 4],
};

export function glyphFor(ch) {
  return GLYPHS[ch.toUpperCase()] || GLYPHS['?'];
}

export function textWidth(str, scale) {
  return str.length * 6 * scale - scale;
}

export function drawText(painter, str, x, y, scale, color, align = 'left') {
  const s = String(str).toUpperCase();
  let cx = x;
  if (align === 'center') cx = x - textWidth(s, scale) / 2;
  if (align === 'right') cx = x - textWidth(s, scale);
  for (const ch of s) {
    const glyph = glyphFor(ch);
    for (let row = 0; row < 7; row++) {
      const bits = glyph[row];
      for (let col = 0; col < 5; col++) {
        if (bits & (16 >> col)) painter.rect(cx + col * scale, y + row * scale, scale, scale, color);
      }
    }
    cx += 6 * scale;
  }
  return cx;
}

export class CanvasPainter {
  constructor(ctx, width, height) {
    this.ctx = ctx;
    this.width = width;
    this.height = height;
    this._glyphCache = new Map();
  }

  _set(color, alpha = 1) {
    const c = parseColor(color);
    this.ctx.fillStyle = `rgba(${c.r},${c.g},${c.b},${c.a * alpha})`;
    this.ctx.strokeStyle = this.ctx.fillStyle;
  }

  clear(color) {
    this._set(color);
    this.ctx.fillRect(0, 0, this.width, this.height);
  }

  rect(x, y, w, h, color, alpha = 1) {
    this._set(color, alpha);
    this.ctx.fillRect(x, y, w, h);
  }

  circle(x, y, r, color, alpha = 1) {
    this._set(color, alpha);
    this.ctx.beginPath();
    this.ctx.arc(x, y, r, 0, Math.PI * 2);
    this.ctx.fill();
  }

  ellipse(x, y, rx, ry, color, alpha = 1) {
    this._set(color, alpha);
    this.ctx.beginPath();
    this.ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    this.ctx.fill();
  }

  polygon(points, color, alpha = 1) {
    if (points.length < 3) return;
    this._set(color, alpha);
    this.ctx.beginPath();
    this.ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) this.ctx.lineTo(points[i][0], points[i][1]);
    this.ctx.closePath();
    this.ctx.fill();
  }

  line(x1, y1, x2, y2, color, width = 2, alpha = 1) {
    this._set(color, alpha);
    this.ctx.lineWidth = width;
    this.ctx.lineCap = 'round';
    this.ctx.beginPath();
    this.ctx.moveTo(x1, y1);
    this.ctx.lineTo(x2, y2);
    this.ctx.stroke();
  }

  ring(x, y, r, color, width = 2, alpha = 1) {
    this._set(color, alpha);
    this.ctx.lineWidth = width;
    this.ctx.beginPath();
    this.ctx.arc(x, y, r, 0, Math.PI * 2);
    this.ctx.stroke();
  }

  vGradient(x, y, w, h, top, bottom, alpha = 1) {
    const g = this.ctx.createLinearGradient(0, y, 0, y + h);
    const ct = parseColor(top);
    const cb = parseColor(bottom);
    g.addColorStop(0, `rgba(${ct.r},${ct.g},${ct.b},${ct.a * alpha})`);
    g.addColorStop(1, `rgba(${cb.r},${cb.g},${cb.b},${cb.a * alpha})`);
    this.ctx.fillStyle = g;
    this.ctx.fillRect(x, y, w, h);
  }

  text(str, x, y, scale, color, align = 'left') {
    drawText(this, str, x, y, scale, color, align);
  }

  // darkness: 0 (full day) .. 1 (deep night). lights punch warm holes in it.
  lightPass(lights, darkness, tint = '#0a1a33') {
    if (darkness <= 0.01) return;
    const ctx = this.ctx;
    const c = parseColor(tint);
    ctx.fillStyle = `rgba(${c.r},${c.g},${c.b},${Math.min(0.86, darkness)})`;
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.globalCompositeOperation = 'lighter';
    for (const L of lights) {
      const g = ctx.createRadialGradient(L.x, L.y, 0, L.x, L.y, L.r);
      const lc = parseColor(L.color || '#ffb45e');
      const a = (L.strength ?? 0.5) * Math.min(1, darkness + 0.25);
      g.addColorStop(0, `rgba(${lc.r},${lc.g},${lc.b},${a})`);
      g.addColorStop(1, `rgba(${lc.r},${lc.g},${lc.b},0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(L.x, L.y, L.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }
}
