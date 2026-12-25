'use strict';
// Мышь ATK Dragonfly A9 SE (приёмник 373B:10C9). Пока только чтение: на связи ли мышь и её заряд. Команд записи здесь нет.
const { DevError } = require('./common');
const READ = { online: 3, battery: 4, ids: 16 }, MODEL = [2, 0x58];
const pack = (cmd) => { const b = Buffer.alloc(17); b[0] = 8; b[1] = cmd; b[16] = (0x55 - 8 - cmd) & 255; return b; };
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
class A9 {
  constructor(io) { this.io = io; this.port = {}; this.model = {}; this.bat = null; this.chg = false; this.batAt = 0; this.was = false; this.every = () => 60000; }
  reset() { this.port = {}; this.model = {}; this.bat = null; this.was = false; }
  match(all) { return all.filter((d) => d.vendorId === 0x373b && d.productId !== 0x11cb && d.productId !== 0x11ca && d.usagePage === 0xff02 && d.usage === 2); }
  async ask(h, cmd, ms) {
    for (let i = 0; i < 20 && await h.read(1); i++);
    await h.write(pack(cmd)); const end = Date.now() + ms;
    while (Date.now() < end) { const r = await h.read(Math.max(10, end - Date.now())); if (r && r.length >= 17 && r[0] === 8 && r[1] === cmd && r[2] === 0) return r; }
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
        if ((await this.ask(h, READ.online, 400))[6] !== 1) { if (this.model[d.path] || d.productId === 0x10c9) found = true; continue; }
        if (this.model[d.path] === undefined) { const m = await this.ask(h, READ.ids, 600); this.model[d.path] = m[6] === MODEL[0] && m[7] === MODEL[1]; if (!this.model[d.path]) { this.io.log('Другая мышь ATK, модель ' + m[6] + '/' + m[7]); found = false; continue; } }
        // Заряд спрашиваем у самой мыши, поэтому не чаще, чем выбрано в настройках.
        if (!this.was || this.bat === null || Date.now() - this.batAt >= this.every()) { const b = await this.ask(h, READ.battery, 600).catch(() => null); if (b && b[6] <= 100) { this.bat = b[6]; this.chg = b[7] === 1; this.batAt = Date.now(); } }
        this.was = true; return { found: true, on: true, wire: d.productId !== 0x10c9, bat: this.bat, chg: this.chg };
      } catch (e) { error = e; if (this.model[d.path] || d.productId === 0x10c9) found = true; } finally { await h.close(); }
    }
    this.was = false; if (error && found) throw error; return { found, on: false };
  }
  async write() { throw new DevError('layout', 'запись в A9 SE не включена'); }
}
module.exports = { A9, has8, pack };
