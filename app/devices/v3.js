'use strict';
// Мышь Attack Shark V3 (1D57:FA60, модель EA). Отчёты те же, что у X1, но датчик PAW3311: другая таблица DPI, другие места переключателей и кнопок.
const { wait, DevError, sum, clamp } = require('./common');
const { X1, good, seal, encodePow, encodeRate, encodeMacro, HELLO, RATES } = require('./x1');
// Код датчика для 50, 100, 150 … 12000 DPI (до 10000 шаг 50, дальше шаг 100 с признаком «дважды»). Таблица из программы производителя.
const T = Buffer.from('01020304050608090a0b0c0e0f101112131516' + '1718191b1c1d1e1f202223242526272 92a2b2c'.replace(/ /g, '') + '2d2f30313233343637' + '38393a3b3d3e3f404143' + '44454647484a4b4c4d4e4f5152535455575859' + '5a5b5c5e5f60616263656667686 96b6c6d6e6f'.replace(/ /g, '') + '7072737475767779 7a7b7c7d7f808182838486'.replace(/ /g, '') + '8788898a8b8d8e8f909193949596979 89a9b9c'.replace(/ /g, '') + '9d9e9fa1a2a3a4a5a7a8a9aaabacaeafb0b1b2b3b5b6b7b8b9bbbcbdbebfc0c2c3c4c5c6c7c9cacbcccdcfd0d1d2d3d4d6d7d8d9dadbdddedfe0e1e3e4e5e6e7e8eaeb', 'hex');
const low = (v) => T[clamp(v / 50, 1, 200) - 1], back = (x) => { const i = T.indexOf(x); return i < 0 ? 0 : (i + 1) * 50; };
// Какие значения умеет мышь: до 10000 шаг 50, до 20000 шаг 100, до 24000 шаг 200 и отдельно 25000.
const norm = (v) => { v = Math.max(50, Math.min(25000, Number(v) || 50)); return v > 24000 ? 25000 : v > 20000 ? Math.min(24000, Math.round(v / 200) * 200) : v > 10000 ? Math.round(v / 100) * 100 : Math.round(v / 50) * 50; };
function code(v) {
  v = norm(v); if (v === 25000) return { x: 0xc7, hi: 0, two: 0, three: 1 };
  const two = v > 12000 ? 1 : 0, half = two ? v / 2 : v, hi = half > 10000 ? 1 : 0; return { x: low(hi ? half / 2 : half), hi, two, three: 0 };
}
const slots = (b) => { const r = []; for (let i = 0; i < 6; i++) if (b[5] >> i & 1) r.push(i); return r; };
const dpiAt = (b, i) => { const v = back(b[8 + i]) * (b[16 + i] === 1 ? 2 : 1); return b[7] >> i & 1 && v * 3 > 24000 ? Math.min(25000, v * 3) : Math.min(25000, v * (b[7] >> i & 1 ? 3 : b[6] >> i & 1 ? 2 : 1)); };
const key = (b, i) => [b[3 + i * 3], b[4 + i * 3], b[5 + i * 3]].join();
function decode(r4, r5, r6, r8) {
  const on = slots(r4), at = on.indexOf(r4[24] - 1);
  return { dpis: on.map((i) => dpiAt(r4, i)), stage: at < 0 ? 0 : at, line: !!(r4[3] & 15), ripple: !!(r4[4] & 15), sleep: (r5[4] & 0xf0) | r5[5] >> 4, deb: r5[10] * 2, rate: RATES[r6[3]], keys: [0, 1, 2, 3, 4].map((i) => key(r8, i)) };
}
function encodeDpi(old, d) {
  const b = Buffer.from(old), on = slots(b), bit = (n, i, x) => { if (x) b[n] |= 1 << i; else b[n] &= ~(1 << i); };
  b[3] = (b[3] & 0xf0) | (d.line ? 1 : 0); b[4] = (b[4] & 0xf0) | (d.ripple ? 1 : 0);
  d.dpis.slice(0, on.length).forEach((v, j) => { const i = on[j]; if (dpiAt(b, i) === v) return; const c = code(v); b[8 + i] = c.x; b[16 + i] = c.hi; bit(6, i, c.two); bit(7, i, c.three); });
  b[24] = on[clamp(d.stage, 0, on.length - 1)] + 1; return seal(4, b);
}
// Меняются только пять кнопок. Кнопка DPI снизу и прокрутка остаются как были.
function encodeButtons(old, list) {
  if (!list.some((x) => x[0] === 2)) throw new DevError('layout', 'нет левого клика');
  const b = Buffer.from(old); list.slice(0, 5).forEach((x, i) => b.set(x.map((n) => clamp(n, 0, 255)), 3 + i * 3)); return seal(8, b);
}
class V3 extends X1 {
  constructor(io, onEvent, hub) { super(io, onEvent, hub, 's3'); }
  steps(b) { const on = slots(b), at = on.indexOf(b[24] - 1); return { dpis: on.map((i) => dpiAt(b, i)), stage: Math.max(0, at) }; }
  async read(all) { return this.withPath(all, async (h) => { const r = {}; for (const id of [4, 5, 6, 8]) r[id] = await this.get(h, id); return decode(r[4], r[5], r[6], r[8]); }); }
  // Мышь иногда отвечает прежним значением, пока сохраняет новое, поэтому перепроверяем и при нужде повторяем.
  async put(h, id, next) {
    const same = async () => { const b = await this.get(h, id); return b.subarray(3).equals(next.subarray(3)); };
    for (let t = 0; t < 2; t++) { await h.setFeature(HELLO); await wait(200); await h.setFeature(next); await wait(350); if (await same()) return; await wait(700); if (await same()) return; }
    this.io.log('V3: отчёт ' + id + ' не совпал'); throw new DevError('verify');
  }
  async write(all, group, data) {
    return this.withPath(all, async (h) => {
      if (group === 'btn') {
        const macros = data.macros || [], old = await this.get(h, 8), list = data.list.map((x, i) => (x[0] === 18 && macros[i] ? (macros[i].length ? [18, 0, i + 1] : [1, 0, 0]) : x)), b = encodeButtons(old, list);
        for (let i = 0; i < list.length; i++) if (macros[i] && macros[i].length) for (const p of encodeMacro(i + 1, macros[i], data.rep)) { await h.setFeature(p); await wait(120); }
        if (!b.equals(old)) await this.put(h, 8, b); return null;
      }
      const id = { dpi: 4, pow: 5, rate: 6 }[group], old = await this.get(h, id), next = { dpi: encodeDpi, pow: encodePow, rate: encodeRate }[group](old, data);
      if (!next.equals(old)) await this.put(h, id, next); return null;
    });
  }
}
module.exports = { V3, decode, encodeDpi, encodeButtons, norm, code, dpiAt, T };
