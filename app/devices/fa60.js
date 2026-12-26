'use strict';
// Приёмник 1D57:FA60 одинаков у нескольких мышей Attack Shark. Какая мышь за ним, говорит она сама: второй байт сообщения 03.
const { wait, DevError } = require('./common');
const MODEL = { ms: 0xb1, s3: 0xea };
const tag = (path) => { const m = /#([^#]*)&\w+#\{/.exec(path || ''); return m ? m[1] : String(path || '').replace(/in$/, ''); };
class Fa60 {
  constructor(io) { this.io = io; this.rec = {}; this.who = {}; this.moved = () => {}; }
  mine(d) { return d.vendorId === 0x1d57 && d.productId === 0xfa60 && d.interface === 2; }
  // Пока мышь молчит, судим по версии приёмника: у V3 она 11.11. Для записи этого мало, там ждём ответа самой мыши.
  model(d) { const r = this.rec[tag(d.path)]; return r && r.model ? r.model : d.release === 0x1111 ? MODEL.s3 : MODEL.ms; }
  match(all, id) { return all.filter((d) => this.mine(d) && this.model(d) === MODEL[id]); }
  state(all, id) { const d = this.match(all, id)[0]; return (d && this.rec[tag(d.path)]) || null; }
  listen(all) {
    for (const d of all) {
      if (!this.mine(d) || d.usagePage !== 0x0a) continue; const k = tag(d.path), had = this.rec[k]; if (had && had.ear) continue;
      const r = this.rec[k] = { model: 0, heard: 0, bat: null, chg: false, ear: true }; this.hear(d, k, r);
    }
  }
  async hear(d, k, r) {
    let h; try { h = await this.io.open(d.path); } catch { if (this.rec[k] === r) delete this.rec[k]; return; }
    try {
      for (;;) {
        const m = await h.read(4000); if (!m || m[0] !== 3 || m.length < 5) continue; r.heard = Date.now();
        if (r.model !== m[1]) { const guess = this.model(d); r.model = m[1]; if (guess !== m[1]) { this.io.log('Приёмник ' + k + ': мышь ' + m[1].toString(16)); this.moved(); } }
        // У V3 изредка сюда попадает кусок движения, похожий на заряд. Резкий скачок принимаем только со второго раза.
        if ((m[2] & 0xfe) === 0x40 && m[3] <= 3 && m[4] <= 100) { const n = m[4]; if (r.model !== MODEL.s3 || r.bat === null || Math.abs(n - r.bat) <= 5 || r.next === n) { r.bat = n; r.chg = m[3] === 2; r.next = null; } else r.next = n; }
        const f = this.who[r.model]; if (f) f(m[2]);
      }
    } catch { /* приёмник вынули */ } finally { if (this.rec[k] === r) delete this.rec[k]; h.close().catch(() => {}); }
  }
  // Настоящая ли это модель: ждём, пока мышь назовёт себя. Без этого не читаем и не пишем.
  async sure(all, id) {
    this.listen(all);
    for (let t = 0; t < 30; t++) { const d = all.find((x) => this.mine(x) && x.usagePage !== 0x0a && (this.rec[tag(x.path)] || {}).model === MODEL[id]); if (d) { const k = tag(d.path); return all.filter((x) => this.mine(x) && tag(x.path) === k); } await wait(100); }
    throw new DevError('sleep', 'мышь не назвала себя');
  }
}
module.exports = { Fa60, MODEL };
