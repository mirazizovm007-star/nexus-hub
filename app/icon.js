'use strict';
// Рисует значок возле часов без окна программы. Цифры заранее подготовлены под каждый размер (digits.bin).
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const SIZES = [[16, 1], [20, 1.25], [24, 1.5], [32, 2]];
let digits = null;
const mask = (n, size) => { if (!digits) digits = zlib.inflateSync(fs.readFileSync(path.join(__dirname, 'digits.bin'))); let at = 0; for (const [s] of SIZES) { if (s === size) break; at += 102 * s * s; } at += (n === null ? 101 : n) * size * size; return digits.subarray(at, at + size * size); };
const hex = (c) => { const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c); return m ? m.slice(1).map((x) => parseInt(x, 16)) : [135, 151, 170]; };
function draw(o, size) {
  const px = new Float64Array(size * size * 4), k = size / 16, p = (v) => Math.round(v * k), n = o.n, none = n === null, part = Math.max(0, Math.min(100, n || 0)) / 100;
  let ink = hex(o.ink); if (o.light && Math.min(...ink) >= 224) ink = [27, 31, 36];
  const fill = hex(o.fill), dim = o.light ? [0, 0, 0, 0.28] : [255, 255, 255, 0.32];
  const dot = (x, y, c, a) => { if (x < 0 || y < 0 || x >= size || y >= size || a <= 0) return; a = Math.min(1, a) * (c[3] === undefined ? 1 : c[3]); const i = (y * size + x) * 4; for (let j = 0; j < 3; j++) px[i + j] = c[j] * a + px[i + j] * (1 - a); px[i + 3] = a + px[i + 3] * (1 - a); };
  const rect = (x, y, w, h, c) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) dot(i, j, c, 1); };
  const shape = (f, c) => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { let s = 0; for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) s += f(x + (i + 0.5) / 5, y + (j + 0.5) / 5) ? 1 : 0; dot(x, y, c, s / 25); } };
  const round = (x, y, w, h, r) => (u, v) => { const dx = Math.max(x + r - u, u - (x + w - r), 0), dy = Math.max(y + r - v, v - (y + h - r), 0); return u >= x && u <= x + w && v >= y && v <= y + h && dx * dx + dy * dy <= r * r; };
  const lw = Math.max(1, Math.round(k * 1.2)), frame = (x, y, w, h) => { const a = round(x, y, w, h, p(2.5)), b = round(x + lw, y + lw, w - lw * 2, h - lw * 2, Math.max(0.5, p(2.5) - lw)); shape((u, v) => a(u, v) && !b(u, v), ink); };
  if (o.style === 1) {
    frame(0, p(4), p(14), p(8.5)); rect(p(14), p(6.5), size - p(14) - p(0.5), p(3.5), ink); const i = lw + Math.max(1, p(1)); if (!none) rect(i, p(4) + i, Math.max(1, Math.round((p(14) - i * 2) * part)), p(8.5) - i * 2, fill);
  } else if (o.style === 2) {
    frame(p(3.5), p(2), p(9), size - p(2)); rect(p(6), 0, p(4), p(2), ink); const i = lw + Math.max(1, p(1)), h = size - p(2) - i * 2, q = Math.max(1, Math.round(h * part)); if (!none) rect(p(3.5) + i, size - i - q, p(9) - i * 2, q, fill);
  } else if (o.style === 3) {
    const m = size / 2, r1 = m - 0.1 * k, r0 = r1 - 2.6 * k, ring = (u, v) => { const d = Math.hypot(u - m, v - m); return d <= r1 && d >= r0; }, turn = (u, v) => ((Math.atan2(u - m, m - v) / Math.PI / 2) + 1) % 1;
    shape(ring, dim); if (!none) shape((u, v) => ring(u, v) && turn(u, v) <= part, fill); shape((u, v) => Math.hypot(u - m, v - m) <= 2.6 * k, ink);
  } else {
    const t = mask(n, size); for (let i = 0; i < t.length; i++) dot(i % size, Math.floor(i / size), ink, t[i] / 255);
    rect(0, size - p(3), size, p(2.5), dim); if (!none) rect(0, size - p(3), Math.max(1, Math.round(size * part)), p(2.5), fill);
  }
  const all = o.old || none ? 0.6 : 1, out = Buffer.alloc(size * size * 4);
  for (let i = 0; i < out.length; i += 4) { out[i] = Math.round(px[i + 2] * all); out[i + 1] = Math.round(px[i + 1] * all); out[i + 2] = Math.round(px[i] * all); out[i + 3] = Math.round(px[i + 3] * 255 * all); }
  return out;
}
module.exports = { draw, SIZES };
