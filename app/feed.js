'use strict';
// Уведомления под колокольчиком: хранятся неделю, не больше ста.
const fs = require('fs');
const WEEK = 7 * 864e5;
class Feed {
  constructor(file, changed) { this.file = file; this.changed = changed; this.list = []; this.seen = 0; try { const d = JSON.parse(fs.readFileSync(file, 'utf8')); if (Array.isArray(d.list)) this.list = d.list.filter((x) => x && typeof x.a === 'string' && Number.isFinite(x.t)); this.seen = Number(d.seen) || 0; } catch { /* ещё пусто */ } this.trim(); }
  trim() { const now = Date.now(); this.list = this.list.filter((x) => now - x.t < WEEK && x.t < now + 864e5).slice(0, 100); }
  add(a, b, k, go) {
    a = String(a || '').slice(0, 160); b = String(b || '').slice(0, 600); if (!a) return; const was = this.list[0];
    // То же самое подряд не копим, только обновляем время.
    if (was && was.a === a && was.b === b && Date.now() - was.t < 600e3) this.list.shift();
    this.list.unshift({ t: Date.now(), a, b, k: /^[a-z]{1,8}$/.test(k) ? k : 'info', go: typeof go === 'string' ? go.slice(0, 20) : '' }); this.save();
  }
  clear() { this.list = []; this.save(); }
  read() { if (this.list.some((x) => x.t > this.seen)) { this.seen = Date.now(); this.save(); } }
  view() { return { list: this.list, seen: this.seen }; }
  save() { this.trim(); clearTimeout(this.timer); this.timer = setTimeout(() => this.flush(), 500); this.changed(this.view()); }
  flush() { clearTimeout(this.timer); this.timer = null; try { fs.writeFileSync(this.file + '.tmp', JSON.stringify({ list: this.list, seen: this.seen })); fs.renameSync(this.file + '.tmp', this.file); } catch { /* запишем со следующим */ } }
}
module.exports = { Feed };
