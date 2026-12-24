'use strict';
// Мышь Attack Shark X1 (1D57:FA60, приёмник). Настройки читаются и меняются отчётами feature 04, 05, 06, 08.
const { wait, DevError, sum, clamp } = require('./common');
const LEN = { 4: 56, 5: 15, 6: 9 };
const HELLO = [0x0c, 0x0a, 1, 0xfe, 1, 0xfe, 0, 0, 0, 0];
const RATES = { 1: 3, 2: 2, 4: 1, 8: 0 };
const good = (id, b) => {
  if (!b || b.length < LEN[id] || b[0] !== id) return false;
  if (id === 6) return RATES[b[3]] !== undefined && (b[3] ^ b[4]) === 0xff;
  const [end, at] = id === 4 ? [49, 50] : [10, 11];
  return sum(b, 3, end) === (b[at] << 8 | b[at + 1]);
};
const seal = (id, b) => { if (id === 6) { b[4] = b[3] ^ 0xff; return b; } const [end, at] = id === 4 ? [49, 50] : [10, 11], s = sum(b, 3, end); b[at] = s >> 8; b[at + 1] = s & 255; return b; };
const slots = (b) => { const r = []; for (let i = 0; i < 8; i++) if (b[5] >> i & 1) r.push(i); return r; };
const dpiAt = (b, i) => ((b[16 + i] << 8 | b[8 + i]) + 1) * (b[6] >> i & 1 ? 100 : 50);
function decode(r4, r5, r6) {
  const on = slots(r4), at = on.indexOf(r4[24] - 1);
  return { dpi: { dpis: on.map((i) => dpiAt(r4, i)), stage: at < 0 ? 0 : at, lod: r4[3] >> 4 ? 1 : 0, sens: [!!(r4[4] >> 4), !!(r4[4] & 15)], ripple: !!(r4[3] & 15) }, pow: { sleep: (r5[4] & 0xf0) | r5[5] >> 4, deb: r5[10] * 2 }, rate: { v: RATES[r6[3]] } };
}
function encodeDpi(old, d) {
  const b = Buffer.from(old), on = slots(b), before = decode4(old);
  b[3] = ((d.lod === before.lod ? b[3] >> 4 : d.lod ? 1 : 0) << 4) | (d.ripple === before.ripple ? b[3] & 15 : d.ripple ? 1 : 0);
  b[4] = ((d.sens[0] ? 1 : 0) << 4) | (d.sens[1] ? 1 : 0);
  d.dpis.slice(0, on.length).forEach((v, j) => {
    const i = on[j]; if (dpiAt(b, i) === v) return;
    // До 26000 шаг 50, выше шаг 100 и отдельный признак.
    const high = v > 26000, n = high ? clamp(v / 100, 261, 400) - 1 : clamp(v / 50, 1, 520) - 1; b[8 + i] = n & 255; b[16 + i] = n >> 8; if (high) b[6] |= 1 << i; else b[6] &= ~(1 << i);
  });
  b[24] = on[clamp(d.stage, 0, on.length - 1)] + 1;
  return seal(4, b);
}
const decode4 = (b) => ({ lod: b[3] >> 4 ? 1 : 0, ripple: !!(b[3] & 15) });
function encodePow(old, d) { const b = Buffer.from(old), t = clamp(d.sleep, 1, 60); b[4] = (t & 0xf0) | (b[4] & 15); b[5] = (t & 15) << 4 | (b[5] & 15); b[10] = clamp(d.deb / 2, 2, 25); return seal(5, b); }
const encodeRate = (old, d) => { const b = Buffer.from(old); b[3] = [8, 4, 2, 1][clamp(d.v, 0, 3)]; return seal(6, b); };
// Заводской порядок 18 ячеек именно для X1; пользователь меняет ячейки 0, 1, 2, 6, 7.
const FACTORY = [[2, 0, 0], [3, 0, 0], [4, 0, 0], [13, 0, 0], [60, 0, 0], [15, 0, 0], [6, 0, 0], [5, 0, 0], [60, 0, 0], ...Array(7).fill([0, 0, 0]), [10, 0, 0], [9, 0, 0]];
function encodeButtons(list) {
  if (!list.some((x) => x[0] === 2)) throw new DevError('layout', 'нет левого клика');
  const cells = FACTORY.map((x) => x.slice()); [0, 1, 2, 6, 7].forEach((cell, i) => { if (list[i]) cells[cell] = list[i].map((n) => clamp(n, 0, 255)); });
  const b = Buffer.alloc(59); b.set([8, 0x3b, 1], 0); cells.forEach((x, i) => b.set(x, 3 + i * 3)); const s = sum(b, 3, 56); b[57] = s >> 8; b[58] = s & 255; return b;
}
// Макрос кнопки: 131 байт тремя отчётами 09. Ячейка считается с единицы.
function encodeMacro(slot, events, rep) {
  const b = Buffer.alloc(131), list = events.slice(0, 46); b.set([9, 0x83, slot, 0, 0, 0, 0, clamp(rep || 1, 1, 50)], 0); b[28] = list.length;
  list.forEach(([key, up, ms], i) => { const d = clamp(ms / 10, 1, 127); b[29 + i * 2] = d | (up ? 0x81 : 1); b[30 + i * 2] = key; });
  const s = sum(b, 3, 128); b[129] = s >> 8; b[130] = s & 255; const body = b.subarray(3);
  return [[60, 0], [60, 60], [8, 120]].map(([n, from], i) => Buffer.concat([Buffer.from([9, n + 4, slot, i]), body.subarray(from, from + n)]));
}
const CELLS = [0, 1, 2, 6, 7];
class X1 {
  constructor(io, onEvent) { this.io = io; this.onEvent = onEvent; this.bat = null; this.chg = false; this.ear = null; this.raw = {}; this.path = null; }
  match(all) { return all.filter((d) => d.vendorId === 0x1d57 && d.productId === 0xfa60 && d.interface === 2); }
  async listen(all) {
    if (this.ear) return; const d = this.match(all).find((x) => x.usagePage === 0x0a); if (!d) return;
    let h; try { h = await this.io.open(d.path); } catch { return; }
    this.ear = h;
    (async () => {
      try {
        for (;;) {
          const r = await h.read(4000); if (!r || r[0] !== 3) continue;
          this.heard = Date.now();
          if ((r[2] & 0xfe) === 0x40 && r[4] <= 100) { this.bat = r[4]; this.chg = r[3] === 2; }
          this.onEvent(r[2]);
        }
      } catch { /* приёмник вынули */ } finally { this.ear = null; h.close().catch(() => {}); }
    })();
  }
  async get(h, id) {
    for (let t = 0; t < 2; t++) {
      await h.setFeature([0xa0, id, LEN[id], 0, 1, 0, 0, 0]); await wait(120);
      for (let i = 0; i < 5; i++) {
        const a = await h.getFeature(0xa0, 8).catch(() => null);
        if (a && a[1] === 1) { const b = await h.getFeature(id, LEN[id]); if (good(id, b)) return Buffer.from(b.subarray(0, LEN[id])); break; }
        await wait(100);
      }
    }
    throw new DevError('sleep', 'отчёт ' + id + ' не получен');
  }
  async withPath(all, fn, quiet) {
    const list = this.match(all).filter((d) => d.usagePage === 0x0b || d.usagePage >= 0xff00); if (!list.length) throw new DevError('none');
    const h = await this.io.open(list[0].path, quiet); try { return await fn(h); } finally { await h.close(); }
  }
  async read(all) { return this.withPath(all, async (h) => { this.raw = { 4: await this.get(h, 4), 5: await this.get(h, 5), 6: await this.get(h, 6) }; return decode(this.raw[4], this.raw[5], this.raw[6]); }); }
  async status(all) { const found = this.match(all).length > 0; let on = found; if (found) await this.listen(all);
    // Приёмник виден всегда, поэтому спрашиваем саму мышь: выключенная или спящая не ответит.
    if (found && Date.now() - (this.heard || 0) > 12000) { try { await this.withPath(all, (h) => this.get(h, 5), true); } catch (e) { if (e.code !== 'sleep') throw e; on = Date.now() - (this.heard || 0) < 12000; } }
    return { found, on, bat: this.bat, chg: this.chg, awake: Date.now() - (this.heard || 0) < 12000 }; }
  async write(all, group, data) {
    return this.withPath(all, async (h) => {
      if (group === 'btn') { const macros = data.macros || [], list = data.list.map((x, i) => (x[0] === 18 ? (macros[i] && macros[i].length ? [18, 0, CELLS[i] + 1] : [1, 0, 0]) : x)), b = encodeButtons(list);
        await this.get(h, 6); await h.setFeature(HELLO); await wait(200);
        for (let i = 0; i < list.length; i++) if (list[i][0] === 18) for (const p of encodeMacro(CELLS[i] + 1, macros[i], data.rep)) { await h.setFeature(p); await wait(120); }
 await h.setFeature(b); await wait(250); return null; }
      const id = { dpi: 4, pow: 5, rate: 6 }[group], enc = { dpi: encodeDpi, pow: encodePow, rate: encodeRate }[group];
      const old = await this.get(h, id), next = enc(old, data);
      if (!next.equals(old)) {
        await h.setFeature(HELLO); await wait(200); await h.setFeature(next); await wait(250);
        const back = await this.get(h, id); if (!back.subarray(3).equals(next.subarray(3))) { this.io.log('X1 не совпало', back); throw new DevError('verify'); }
      }
      return null;
    });
  }
}
module.exports = { X1, decode, encodeDpi, encodePow, encodeRate, encodeButtons, encodeMacro, seal, good, FACTORY };
