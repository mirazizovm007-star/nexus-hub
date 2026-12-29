'use strict';
// Статистика мышей: щелчки, путь, время в руке. Только по желанию, хранится на этом компьютере 60 дней.
const fs = require('fs');
const PIDS = [[/VID_1D57&PID_FA60/, 'fa60'], [/VID_32C2&PID_0027/, 'fc'], [/VID_373B&PID_10C9/, 'a9'], [/VID_24AE&PID_2015/, 'rp'], [/VID&0232C2_PID&0026/, 'fc'], [/VID&02373B_PID&1135/, 'a9']];
const dayOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
class Stats {
  // take() отдаёт накопленное помощником, who(имя) = наше устройство, dpi(устройство) = текущий DPI или 0
  constructor(file, take, near, dpi) { this.file = file; this.take = take; this.near = near; this.dpi = dpi; this.days = {}; try { const d = JSON.parse(fs.readFileSync(file, 'utf8')); if (d && d.days && typeof d.days === 'object') this.days = d.days; } catch { /* пусто */ } }
  who(name) { const p = PIDS.find((x) => x[0].test(name)); if (!p) return 'other'; if (p[1] !== 'fa60') return p[1]; return this.near('s3') && !this.near('ms') ? 's3' : 'ms'; }
  poll() {
    let list = null; try { list = this.take(); } catch { return false; } if (!list || !list.length) return false; let any = false; const day = dayOf(new Date()), d = this.days[day] = this.days[day] || {};
    for (const x of list) { if (!x.ms && !x.way && !x.btn.some(Boolean)) continue; const id = this.who(x.name), o = d[id] = d[id] || { b: [0, 0, 0, 0], w: 0, ms: 0 }, dpi = this.dpi(id); any = true; o.b[0] += x.btn[0]; o.b[1] += x.btn[1]; o.b[2] += x.btn[2]; o.b[3] += x.btn[3] + x.btn[4]; o.ms += x.ms; if (dpi) o.w += x.way / dpi * 0.0254; }
    const keep = dayOf(new Date(Date.now() - 60 * 864e5)); for (const k of Object.keys(this.days)) if (k < keep) delete this.days[k];
    if (!Object.keys(d).length) delete this.days[day]; if (any) this.flush(); return any;
  }
  clear() { try { this.take(); } catch { /* помощник не работает */ } this.days = {}; this.flush(); }
  flush() { try { fs.writeFileSync(this.file + '.tmp', JSON.stringify({ days: this.days })); fs.renameSync(this.file + '.tmp', this.file); } catch { /* в другой раз */ } }
}
module.exports = { Stats, dayOf };
