'use strict';
// Простая мышь Rapoo M50 Plus: в саму мышь записать ничего нельзя, поэтому свою скорость и действия кнопок ведёт nexmouse.dll.
// Модуль загружается, только когда приёмник вставлен и что-то включено. Здесь же общие настройки мышей Windows.
const path = require('path');
const K = { ctrl: 0xa2, shift: 0xa0, alt: 0xa4, win: 0x5b };
const combo = (mods, vk) => [...mods.map((m) => [0, K[m]]), [0, vk], [1, vk], ...mods.slice().reverse().map((m) => [1, K[m]])];
const tap = (vk) => [[0, vk], [1, vk]];
// Действия: ключ из настроек → что отправить. Повтор при удержании только у громкости.
const DO = {
  mid: [[2, 0x20], [2, 0x40]], back: tap(0xa6), fwd: tap(0xa7), dbl: [[2, 2], [2, 4], [2, 2], [2, 4]], copy: combo(['ctrl'], 0x43), paste: combo(['ctrl'], 0x56), cut: combo(['ctrl'], 0x58), undo: combo(['ctrl'], 0x5a), redo: combo(['ctrl'], 0x59), all: combo(['ctrl'], 0x41), save: combo(['ctrl'], 0x53), find: combo(['ctrl'], 0x46), print: combo(['ctrl'], 0x50), close: combo(['ctrl'], 0x57),
  enter: tap(0x0d), del: tap(0x2e), esc: tap(0x1b), sw: combo(['alt'], 0x09), shot: combo(['win', 'shift'], 0x53), desk: combo(['win'], 0x44), play: tap(0xb3), next: tap(0xb0), prev: tap(0xb1), up: tap(0xaf), down: tap(0xae), mute: tap(0xad), off: []
};
const SELF = ['mid', 'back', 'fwd'], REPEAT = ['up', 'down'];
// Коды клавиш макросов (USB HID) → коды Windows.
const VK = { 40: 0x0d, 41: 0x1b, 42: 8, 43: 9, 44: 0x20, 45: 0xbd, 46: 0xbb, 47: 0xdb, 48: 0xdd, 49: 0xdc, 50: 0xdc, 51: 0xba, 52: 0xde, 53: 0xc0, 54: 0xbc, 55: 0xbe, 56: 0xbf, 57: 0x14, 70: 0x2c, 71: 0x91, 72: 0x13, 73: 0x2d, 74: 0x24, 75: 0x21, 76: 0x2e, 77: 0x23, 78: 0x22, 79: 0x27, 80: 0x25, 81: 0x28, 82: 0x26, 83: 0x90, 84: 0x6f, 85: 0x6a, 86: 0x6d, 87: 0x6b, 88: 0x0d, 99: 0x6e, 100: 0xe2, 101: 0x5d, 224: 0xa2, 225: 0xa0, 226: 0xa4, 227: 0x5b, 228: 0xa3, 229: 0xa1, 230: 0xa5, 231: 0x5c };
const vk = (u) => VK[u] || (u >= 4 && u <= 29 ? 0x41 + u - 4 : u >= 30 && u <= 38 ? 0x31 + u - 30 : u === 39 ? 0x30 : u >= 58 && u <= 69 ? 0x70 + u - 58 : u >= 89 && u <= 97 ? 0x61 + u - 89 : u === 98 ? 0x60 : 0);
function macro(list, times) {
  const one = [], down = new Set(); for (const [u, up, wait] of Array.isArray(list) ? list.slice(0, 40) : []) { const c = vk(u); if (!c || (up && !down.has(c))) continue; if (up) down.delete(c); else down.add(c); one.push([up ? 1 : 0, c, Math.max(up ? 8 : 0, Math.min(1200, Number(wait) || 0))]); }
  for (const c of down) one.push([1, c, 8]); const out = []; for (let i = 0; i < Math.max(1, Math.min(10, times || 1)) && out.length + one.length <= 500; i++) out.push(...one.map((s, n) => (i && !n ? [s[0], s[1], Math.max(30, s[2])] : s))); return out;
}
// Что сделать с каждой из трёх кнопок: null = не трогать.
function plan(rp, macs, times) {
  const r = rp || {}, keys = Array.isArray(r.keys) ? r.keys : SELF, sp = Math.max(1, Math.min(20, Math.round(Number(r.speed)) || 10));
  return { own: !!r.own, speed: sp, btn: SELF.map((self, i) => { const k = keys[i]; if (!r.on || !k || k === self) return null; const m = /^x:([0-2])$/.exec(k), s = m ? macro((macs || [])[Number(m[1])], times) : Object.hasOwn(DO, k) ? DO[k] : null; return s && (s.length || k === 'off') ? { steps: s, repeat: REPEAT.includes(k) } : null; }) };
}
const pack = (steps) => { const b = Buffer.alloc(Math.max(1, steps.length) * 8); steps.forEach(([kind, code, wait = 0], i) => { b.writeUInt16LE(kind, i * 8); b.writeUInt16LE(code, i * 8 + 2); b.writeUInt32LE(wait, i * 8 + 4); }); return b; };
function real() {
  const koffi = require('koffi'), u = koffi.load('user32.dll'); let lib = null;
  const spi = u.func('int __stdcall SystemParametersInfoW(uint32_t act, uint32_t n, _Inout_ int32_t *v, uint32_t save)'), put = u.func('SystemParametersInfoW', 'int', ['uint32_t', 'uint32_t', 'intptr_t', 'uint32_t']);
  const dbl = u.func('uint32_t __stdcall GetDoubleClickTime()'), met = u.func('int __stdcall GetSystemMetrics(int i)');
  const get = (act, len = 1) => { const o = new Int32Array(len); return spi(act, 0, o, 0) ? [...o] : null; };
  const load = () => { if (lib) return lib; const l = koffi.load(path.join(__dirname, 'nexmouse.dll')); return (lib = { start: l.func('int nm_start(str16 m)'), stop: l.func('void nm_stop()'), action: l.func('int nm_action(int i, int on, int rep, const uint8_t *s, int n)'), speed: l.func('int nm_speed(int on, int v)'), base: l.func('int nm_base(int v)'), state: l.func('void nm_state(_Out_ int32_t *o)'), stat: l.func('void nm_stat(int on)'), tally: l.func('int nm_tally(uint8_t *o, int max)') }); };
  const later = (fn, ...a) => new Promise((ok, no) => fn.async(...a, (e, r) => (e ? no(e) : ok(r))));
  return {
    start: () => load().start('VID_24AE&PID_2015'), stop: () => { if (lib) lib.stop(); }, action: (i, a) => load().action(i, a ? 1 : 0, a && a.repeat ? 1 : 0, pack(a ? a.steps : []), a ? a.steps.length : 0), speed: (on, v) => load().speed(on, v),
    stat: (on) => load().stat(on ? 1 : 0), tally: () => { const b = Buffer.alloc(440 * 16), n = load().tally(b, 16), o = []; for (let i = 0; i < n; i++) { const p = b.subarray(i * 440, i * 440 + 440); o.push({ name: p.subarray(0, 400).toString('utf16le').replace(/\0[^]*$/, ''), btn: [0, 1, 2, 3, 4].map((k) => p.readUInt32LE(400 + k * 4)), wheel: p.readUInt32LE(420), ms: p.readUInt32LE(424), way: p.readDoubleLE(432) }); } return o; },
    state: () => { if (!lib) return null; const o = new Int32Array(10); lib.state(o); return [...o]; },
    get: () => ({ speed: (get(0x70) || [10])[0], accel: !!(get(0x03, 3) || [0, 0, 0])[2], lines: Math.max(1, (get(0x68) || [3])[0]), dbl: dbl(), swap: !!met(23) }),
    // Запись как в окне «Мышь» самой Windows: сохраняется и сообщается всем программам.
    set: async (k, v, running) => {
      if (k === 'speed') return running ? load().base(v) : later(put, 0x71, 0, v, 3); if (k === 'accel') return later(spi, 0x04, 0, new Int32Array(v ? [6, 10, 1] : [0, 0, 0]), 3);
      if (k === 'lines') return later(put, 0x69, v, 0, 3); if (k === 'dbl') return later(put, 0x20, v, 0, 3); if (k === 'swap') return later(put, 0x21, v ? 1 : 0, 0, 3); return 0;
    }
  };
}
const LIMIT = { speed: [1, 20], lines: [1, 30], dbl: [200, 900] };
class Mouse {
  constructor(log, api) { this.log = log; this.api = api || null; this.dead = false; this.here = false; this.want = null; this.run = false; this.done = ['', '', '']; this.sp = ''; this.count = false; this.counting = false; }
  // Счётчик щелчков живёт в том же помощнике: два приёмника событий мыши в одной программе мешали бы друг другу.
  stats(on) { if (this.count === !!on) return; this.count = !!on; this.sync(); }
  tally() { return this.run && this.counting ? this.api.tally() : []; }
  lib() { if (this.dead) return null; if (!this.api) try { if (process.platform !== 'win32') throw new Error('только Windows'); this.api = real(); } catch (e) { this.dead = true; this.log('Помощник мыши: ' + e.message); } return this.api; }
  present(on) { if (this.here === !!on) return; this.here = !!on; this.sync(); }
  apply(rp, macs, times) { this.want = plan(rp, macs, times); this.sync(); }
  sync() {
    const w = this.here && this.want || plan(null), need = this.count || !!(w.own || w.btn.some(Boolean)); if (!need) { if (this.run) { this.api.stop(); this.run = false; this.counting = false; this.log('Помощник мыши остановлен'); } return; }
    const a = this.lib(); if (!a) return;
    try {
      if (!this.run) { if (!a.start()) throw new Error('не запустился'); this.run = true; this.done = ['', '', '']; this.sp = ''; this.log('Помощник мыши работает'); }
      if (this.count !== this.counting) { a.stat(this.count); this.counting = this.count; }
      w.btn.forEach((b, i) => { const t = b ? JSON.stringify(b) : ''; if (t !== this.done[i]) { a.action(i, b); this.done[i] = t; } }); const s = w.own + ':' + w.speed; if (s !== this.sp) { a.speed(w.own ? 1 : 0, w.speed); this.sp = s; }
    } catch (e) { this.log('Помощник мыши: ' + e.message); this.dead = true; }
  }
  stop() { if (this.run) try { this.log('Помощник мыши: ' + JSON.stringify(this.api.state())); this.api.stop(); } catch { /* уже остановлен */ } this.run = false; }
  get() { const a = this.lib(); if (!a) return null; try { const o = a.get(), s = this.run && a.state(); if (s) o.speed = s[7]; return o; } catch (e) { this.log('Настройки мыши: ' + e.message); return null; } }
  async set(k, v) {
    const a = this.lib(), r = LIMIT[k]; if (!a || !(r || k === 'accel' || k === 'swap')) return this.get(); const n = r ? Math.max(r[0], Math.min(r[1], Math.round(Number(v)) || r[0])) : !!v;
    try { const ok = await a.set(k, n, this.run); this.log(`Настройка Windows ${k}: ${n}${ok ? '' : ', отказ'}`); if (k === 'speed' && this.run) await new Promise((x) => setTimeout(x, 60)); } catch (e) { this.log('Настройка Windows: ' + e.message); } return this.get();
  }
}
module.exports = { Mouse, plan, macro, vk, DO, pack };
