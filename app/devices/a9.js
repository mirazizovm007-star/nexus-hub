'use strict';
// Мышь ATK Dragonfly A9 SE (приёмник 373B:10C9). Настройки лежат в памяти мыши, у каждой есть своя контрольная сумма.
// Меняется только нужная ячейка, после записи она читается обратно. Не совпало: возвращаем прежнее значение.
const { DevError, clamp, wait } = require('./common');
const CMD = { online: 3, battery: 4, set: 7, get: 8, ids: 16 }, MODEL = [2, 0x58];
const pack = (cmd, addr = 0, len = 0, data = []) => {
  if (!Object.values(CMD).includes(cmd)) throw new DevError('layout', 'лишняя команда');
  const b = Buffer.alloc(17); b.set([8, cmd, 0, addr >> 8, addr & 255, len, ...data]); let s = 0; for (let i = 0; i < 16; i++) s += b[i]; b[16] = (0x55 - s) & 255; return b;
};
// Нужен раздел, который принимает отчёт № 8 длиной 16 байт: рядом есть похожий для другого.
function has8(d) {
  let id = 0, size = 0, count = 0;
  for (let i = 0; i < d.length;) {
    const p = d[i], n = [0, 1, 2, 4][p & 3], t = p & 0xfc; let v = 0; for (let k = 0; k < n; k++) v += (d[i + 1 + k] || 0) * 2 ** (8 * k);
    if (t === 0x84) id = v; else if (t === 0x74) size = v; else if (t === 0x94) count = v; else if (t === 0x90 && id === 8 && size * count === 128) return true;
    i += 1 + n;
  }
  return false;
}
// Датчик PAW3311: код в мыши на каждые 50 DPI, до 10 000. Выше включается удвоение.
const UP = new Set([57, 74, 91, 97, 108, 114, 125, 131, 137, 142, 148, 154, 159, 165, 171, 176, 177, 182, 188, 193, 194, 199]);
const CODE = Array.from({ length: 201 }, (_, i) => (i === 6 ? 6 : Math.floor(1.175 * i + 1e-9) + (UP.has(i) ? 1 : 0)));
const dpiOf = (code, dbl) => { let i = CODE.indexOf(code); if (i < 1) { if (!code || code > 235) throw new DevError('layout', 'DPI ' + code); i = CODE.findIndex((x) => x > code) - 1; } return i * 50 * (dbl ? 2 : 1); };
function dpiCell(v) { const n = clamp(v, 200, 15000), dbl = n > 10000, c = CODE[dbl ? Math.round(n / 100) : Math.round(n / 50)]; return quad([c, c, dbl ? 0x22 : 0]); }
const pair = (v) => [v & 255, (0x55 - v) & 255], quad = (a) => [...a, (0x55 - a[0] - a[1] - a[2]) & 255];
const okPair = (m, a) => ((m[a] + m[a + 1]) & 255) === 0x55, okQuad = (m, a) => ((m[a] + m[a + 1] + m[a + 2] + m[a + 3]) & 255) === 0x55;
const RATE = [8, 4, 2, 1], KEY = (i) => 0x60 + i * 4, COMBO = (i) => 0x100 + i * 0x20, MACRO = (i) => 0x300 + i * 0x180;
// Сочетание клавиш: вниз по порядку, вверх в обратном. Тип 0: Ctrl, Shift и другие, 1: обычная клавиша, 2: мультимедиа.
function comboOf(k) {
  const [t, a, b] = k.split(':'), it = [];
  if (t === 'c') { const n = parseInt(a, 16); it.push([0x82, n & 255, n >> 8], [0x42, n & 255, n >> 8]); } else {
    const mods = [1, 2, 4, 8, 16, 32, 64, 128].filter((x) => Number(a) & x); for (const m of mods) it.push([0x80, m, 0]); if (Number(b)) it.push([0x81, Number(b), 0], [0x41, Number(b), 0]); for (const m of mods.reverse()) it.push([0x40, m, 0]);
  }
  const out = [it.length, ...it.flat()]; out.push((0x55 - out.reduce((x, y) => x + y, 0)) & 255); return out;
}
function comboFrom(b) {
  const n = b[0]; if (!n || n > 10) return null; if ((b.subarray(0, n * 3 + 2).reduce((x, y) => x + y, 0) & 255) !== 0x55) return null;
  let mods = 0; const keys = [], media = []; for (let i = 0; i < n; i++) { const [f, v, w] = b.subarray(1 + i * 3, 4 + i * 3); if (!(f & 0x80)) continue; const t = f & 7; if (t === 0) mods |= v; else if (t === 1) keys.push(v); else if (t === 2) media.push(v | w << 8); else return null; }
  const k = media.length === 1 && !mods && !keys.length ? 'c:' + media[0].toString(16) : !media.length && keys.length <= 1 ? `s:${mods}:${keys[0] || 0}` : null;
  return k && Buffer.from(comboOf(k)).equals(b.subarray(0, n * 3 + 2)) ? k : null;
}
// Макрос: 31 служебный байт, число действий, по 5 байт на действие. Пауза записывается после действия.
function macroOf(list) {
  const ev = list.slice(0, 70), out = [ev.length];
  ev.forEach(([code, up, ], i) => { const ms = i + 1 < ev.length ? clamp(ev[i + 1][2], 1, 60000) : 1, mod = code >= 224 && code <= 231; out.push((up ? 0x40 : 0x80) | (mod ? 0 : 1), mod ? 1 << (code - 224) : code, 0, ms >> 8, ms & 255); });
  out.push((0x55 - out.reduce((x, y) => x + y, 0)) & 255); return [8, ...Array(8).fill(2), ...Array(22).fill(255), ...out];
}
function decode(m) {
  for (const a of [0, 2, 4, 0x0a, 0xa9, 0xab, 0xad, 0xaf, 0xb1, 0xb5, 0xb7, 0xb9]) if (!okPair(m, a)) throw new DevError('layout', 'контрольная сумма ' + a.toString(16));
  const count = m[2], rate = RATE.indexOf(m[0]); if (count < 1 || count > 8 || rate < 0) throw new DevError('layout', 'ступени ' + count + ', частота ' + m[0]);
  const dpis = []; for (let i = 0; i < 8; i++) { const a = 0x0c + i * 4; if (!okQuad(m, a)) throw new DevError('layout', 'DPI ' + i); dpis.push(dpiOf(m[a], m[a + 2] & 2)); }
  const keys = []; for (let i = 0; i < 6; i++) { const a = KEY(i); if (!okQuad(m, a)) throw new DevError('layout', 'кнопка ' + i); keys.push([...m.subarray(a, a + 3)].join()); }
  return { dpis, count, stage: Math.min(m[4], count - 1), rate, lod: m[0x0a] - 1, deb: m[0xa9], sync: m[0xab] === 1, sleep: m[0xad] * 10, line: m[0xaf] === 1, ripple: m[0xb1] === 1, perf: m[0xb9], keys };
}
class A9 {
  constructor(io) { this.io = io; this.port = {}; this.model = {}; this.bat = null; this.chg = false; this.batAt = 0; this.was = false; this.now = null; this.every = () => 60000; }
  reset() { this.port = {}; this.model = {}; this.bat = null; this.was = false; this.now = null; }
  match(all) { return all.filter((d) => d.vendorId === 0x373b && d.productId !== 0x11cb && d.productId !== 0x11ca && d.usagePage === 0xff02 && d.usage === 2); }
  async ask(h, cmd, ms, addr = 0, len = 0, data) {
    for (let i = 0; i < 20 && await h.read(1); i++);
    await h.write(pack(cmd, addr, len, data)); const end = Date.now() + ms;
    while (Date.now() < end) { const r = await h.read(Math.max(10, end - Date.now())); if (r && r.length >= 17 && r[0] === 8 && r[1] === cmd && (r[3] << 8 | r[4]) === addr) { if (r[2]) throw new DevError('verify', 'мышь отказала, код ' + r[2]); return r; } }
    throw new DevError('sleep', 'нет ответа на ' + cmd);
  }
  async status(all) {
    const list = this.match(all), left = new Set(list.map((d) => d.path)); for (const p of Object.keys(this.port)) if (!left.has(p)) { delete this.port[p]; delete this.model[p]; }
    // Кабель важнее приёмника: через него мышь отвечает всегда.
    list.sort((a, b) => (a.productId === 0x10c9 ? 1 : 0) - (b.productId === 0x10c9 ? 1 : 0));
    let found = false, error = null;
    for (const d of list) {
      if (this.port[d.path] === false || this.model[d.path] === false) continue;
      let h; try { h = await this.io.open(d.path, true); } catch (e) { error = e; if (d.productId === 0x10c9) found = true; continue; }
      try {
        if (this.port[d.path] === undefined) this.port[d.path] = has8(await h.descr()); if (!this.port[d.path]) continue;
        if ((await this.ask(h, CMD.online, 400))[6] !== 1) { if (this.model[d.path] || d.productId === 0x10c9) found = true; continue; }
        if (this.model[d.path] === undefined) { const m = await this.ask(h, CMD.ids, 600); this.model[d.path] = m[6] === MODEL[0] && m[7] === MODEL[1]; if (!this.model[d.path]) { this.io.log('Другая мышь ATK, модель ' + m[6] + '/' + m[7]); found = false; continue; } }
        // Заряд спрашиваем у самой мыши, поэтому не чаще, чем выбрано в настройках.
        if (!this.was || this.bat === null || Date.now() - this.batAt >= this.every()) { const b = await this.ask(h, CMD.battery, 600).catch(() => null); if (b && b[6] <= 100) { this.bat = b[6]; this.chg = b[7] === 1; this.batAt = Date.now(); } }
        this.was = true; this.now = d.path; return { found: true, on: true, wire: d.productId !== 0x10c9, bat: this.bat, chg: this.chg };
      } catch (e) { error = e; if (this.model[d.path] || d.productId === 0x10c9) found = true; } finally { await h.close(); }
    }
    this.was = false; this.now = null; if (error && found) throw error; return { found, on: false };
  }
  async run(all, fn) {
    const d = this.now && this.match(all).find((x) => x.path === this.now); if (!d) throw new DevError(this.match(all).length ? 'sleep' : 'none');
    const h = await this.io.open(d.path, true);
    try { if ((await this.ask(h, CMD.online, 400))[6] !== 1) throw new DevError('sleep'); return await fn(h); } finally { await h.close(); }
  }
  async get(h, addr, len) { const out = []; for (let i = 0; i < len; i += 10) { const n = Math.min(10, len - i), r = await this.ask(h, CMD.get, 600, addr + i, n); out.push(r.subarray(6, 6 + n)); } return Buffer.concat(out); }
  async image(h) { const m = Buffer.alloc(0xc0); for (const [a, n] of [[0, 0x2c], [0x60, 24], [0xa9, 10], [0xb5, 6]]) (await this.get(h, a, n)).copy(m, a); return m; }
  async read(all) {
    return this.run(all, async (h) => {
      const m = await this.image(h), x = decode(m);
      for (let i = 0; i < 6; i++) { const c = Number(x.keys[i].split(',')[0]); if (c === 5) x.keys[i] = comboFrom(await this.get(h, COMBO(i), 32)) || 'r:' + x.keys[i]; else if (c === 6) { const n = Number(x.keys[i].split(',')[1]); x.keys[i] = n < 3 ? 'x:' + n : 'r:' + x.keys[i]; } }
      return x;
    });
  }
  // Одна ячейка: прочитать, записать, прочитать снова. Не вышло два раза: вернуть прежнее.
  async cell(h, addr, data) {
    const want = Buffer.from(data), old = await this.get(h, addr, want.length); if (old.equals(want)) return;
    this.io.log(`A9 SE ${addr.toString(16)}: было ${old.toString('hex')}, пишем ${want.toString('hex')}`);
    const put = async (b) => { for (let i = 0; i < b.length; i += 10) { const p = b.subarray(i, i + 10); await this.ask(h, CMD.set, 800, addr + i, p.length, p); } await wait(20); return (await this.get(h, addr, b.length)).equals(b); };
    let err = null; for (let t = 0; t < 2; t++) { try { if (await put(want)) return; err = null; } catch (e) { err = e; } }
    let back = false; for (let t = 0; t < 3 && !back; t++) { try { back = await put(old); } catch { await wait(150); } }
    this.io.log('A9 SE ' + addr.toString(16) + (back ? ': вернули прежнее' : ': прежнее вернуть не удалось')); throw err || new DevError('verify', 'ячейка ' + addr.toString(16));
  }
  async write(all, group, d) {
    return this.run(all, async (h) => {
      decode(await this.image(h)); // незнакомое содержимое памяти: ничего не пишем
      const cells = [];
      if (group === 'dpi') { const n = clamp(d.count, 1, 8); d.dpis.slice(0, 8).forEach((v, i) => cells.push([0x0c + i * 4, dpiCell(v), i])); cells.push([2, pair(n)], [4, pair(clamp(d.stage, 0, n - 1))]);
        // Значение, которое и так даёт нужный DPI, не трогаем.
        const m = await this.image(h); for (let i = cells.length - 1; i >= 0; i--) { const [a, , k] = cells[i]; if (k !== undefined && dpiOf(m[a], m[a + 2] & 2) === d.dpis[k]) cells.splice(i, 1); }
      } else if (group === 'rate') cells.push([0, pair(RATE[clamp(d.v, 0, 3)])]);
      else if (group === 'sens') { cells.push([0x0a, pair(clamp(d.lod, 0, 1) + 1)], [0xab, pair(d.sync ? 1 : 0)], [0xaf, pair(d.line ? 1 : 0)], [0xb1, pair(d.ripple ? 1 : 0)]); if (d.perf === 0 || d.perf === 1) cells.push([0xb9, pair(d.perf)]); } else if (group === 'pow') { const t = clamp(d.sleep / 10, 1, 180); cells.push([0xa9, pair(clamp(d.deb, 0, 20))], [0xad, pair(t)], [0xb7, pair(t)], [0xb5, pair(1)]); } else if (group === 'btn') {
        if (!Array.isArray(d.keys) || d.keys.length !== 6 || !d.keys.includes('1,1,0')) throw new DevError('layout', 'нет левого клика');
        const keys = d.keys.map((k, i) => [k, i]).sort((a, b) => (b[0] === '1,1,0') - (a[0] === '1,1,0')), done = {};
        for (const [k, i] of keys) {
          const t = k[0]; if (t === 'r') continue;
          if (t === 'x') { const n = clamp(k.split(':')[1], 0, 2), ev = (d.macros || [])[n] || []; if (!ev.length) { cells.push([KEY(i), quad([0, 0, 0])]); continue; } if (!done[n]) { cells.push([MACRO(n), macroOf(ev)]); done[n] = true; } cells.push([KEY(i), quad([6, n, clamp(d.rep || 1, 1, 250)])]); } else if (t === 's' || t === 'c') cells.push([COMBO(i), comboOf(k)], [KEY(i), quad([5, 0, 0])]);
          else { const c = k.split(',').map(Number); if (c.length !== 3 || !(c[0] in { 0: 1, 1: 1, 2: 1, 3: 1, 7: 1 }) || c.some((x) => !(x >= 0 && x < 256))) throw new DevError('layout', 'действие ' + k); cells.push([KEY(i), quad(c)]); }
        }
      } else throw new DevError('layout', 'нет такой группы: ' + group);
      for (const [a, b] of cells) await this.cell(h, a, b);
      return null;
    });
  }
}
module.exports = { A9, has8, pack, decode, dpiCell, dpiOf, comboOf, comboFrom, macroOf, CODE };
