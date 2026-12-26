'use strict';
// Простая клавиатура Remax BT-08: свои действия редких клавиш ведёт nexkeys.dll. Модуль загружается, только когда есть что делать.
const path = require('path'); const { DO, macro, pack } = require('./mouse');
// Имя клавиши на картинке → код Windows (скан-код, 0x100 = расширенная). Набор текста сюда намеренно не входит.
const CODE = { F1: 0x3b, F2: 0x3c, F3: 0x3d, F4: 0x3e, F5: 0x3f, F6: 0x40, F7: 0x41, F8: 0x42, F9: 0x43, F10: 0x44, F11: 0x57, F12: 0x58, PrtSc: 0x137, ScrLk: 0x46, Pause: 0x45, Ins: 0x152, Home: 0x147, PgUp: 0x149, End: 0x14f, PgDn: 0x151, Caps: 0x3a, LWin: 0x15b, RWin: 0x15c, Menu: 0x15d, 'N/': 0x135, 'N*': 0x37, 'N-': 0x4a, 'N+': 0x4e, NEnter: 0x11c, 'N.': 0x53, N0: 0x52, N1: 0x4f, N2: 0x50, N3: 0x51, N4: 0x4b, N5: 0x4c, N6: 0x4d, N7: 0x47, N8: 0x48, N9: 0x49 };
const OFF = { win: ['LWin', 'RWin'], ins: ['Ins'], caps: ['Caps'] }, EXTRA = { calc: [[0, 0xb7], [1, 0xb7]] }, APP = /^run:([A-Za-z]:\\[^"<>|?*\0]{1,280}\.(?:exe|lnk))$/i;
// Что назначить: код клавиши → { steps, repeat, app }. Лишнее и повреждённое пропускаем.
function plan(rx, macs, times) {
  const r = rx || {}, out = {}; for (const k of Object.keys(OFF)) if (r[k] === true) for (const n of OFF[k]) out[CODE[n]] = { steps: [], repeat: false, app: '' };
  if (r.on === true && r.keys && typeof r.keys === 'object') for (const n of Object.keys(r.keys)) {
    if (!Object.hasOwn(CODE, n)) continue; const a = String(r.keys[n]), m = /^x:([0-2])$/.exec(a), p = APP.exec(a), s = m ? macro((macs || [])[Number(m[1])], times) : p ? [] : Object.hasOwn(EXTRA, a) ? EXTRA[a] : Object.hasOwn(DO, a) ? DO[a] : null;
    if (s && (s.length || a === 'off' || p)) out[CODE[n]] = { steps: s, repeat: a === 'up' || a === 'down', app: p ? p[1] : '' };
  }
  return out;
}
function real() {
  const l = require('koffi').load(path.join(__dirname, 'nexkeys.dll')), start = l.func('int nk_start(int test)'), stop = l.func('void nk_stop()'), act = l.func('int nk_action(int key, int on, int rep, const uint8_t *s, int n, str16 app)'), st = l.func('void nk_state(_Out_ int32_t *o)');
  return { start: () => start(0), stop: () => stop(), action: (k, a) => act(k, a ? 1 : 0, a && a.repeat ? 1 : 0, pack(a ? a.steps : []), a ? a.steps.length : 0, a && a.app ? a.app : null), state: () => { const o = new Int32Array(8); st(o); return [...o]; } };
}
class Keys {
  constructor(log, api) { this.log = log; this.api = api || null; this.dead = false; this.here = false; this.want = {}; this.run = false; this.done = {}; }
  present(on) { if (this.here === !!on) return; this.here = !!on; this.sync(); }
  apply(rx, macs, times) { this.want = plan(rx, macs, times); this.sync(); }
  sync() {
    const w = this.here ? this.want : {}, ks = Object.keys(w); if (!ks.length) { this.stop(); return; } if (this.dead) return;
    try {
      if (!this.api) { if (process.platform !== 'win32') throw new Error('только Windows'); this.api = real(); }
      if (!this.run) { if (!this.api.start()) throw new Error('не запустился'); this.run = true; this.done = {}; this.log('Помощник клавиш работает'); }
      for (const k of Object.keys(this.done)) if (!w[k]) { this.api.action(Number(k), null); delete this.done[k]; }
      for (const k of ks) { const t = JSON.stringify(w[k]); if (this.done[k] !== t) { this.api.action(Number(k), w[k]); this.done[k] = t; } }
    } catch (e) { this.log('Помощник клавиш: ' + e.message); this.dead = true; }
  }
  stop() { if (this.run) try { this.log('Помощник клавиш: ' + JSON.stringify(this.api.state())); this.api.stop(); } catch { /* уже остановлен */ } this.run = false; this.done = {}; }
}
module.exports = { Keys, plan, CODE, APP };
