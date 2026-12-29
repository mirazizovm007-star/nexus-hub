'use strict';
// Общая очередь: у каждого устройства своя, чтобы команды не перемешивались.
const { hexs, DevError, wait } = require('./common');
const { X98, packet, chunks } = require('./x98'); const { X1 } = require('./x1'); const { Furycube } = require('./furycube'); const { Headset } = require('./headset'); const { A9 } = require('./a9'); const { Rapoo } = require('./rapoo'); const { V3 } = require('./v3'); const { Remax } = require('./remax'); const { Fa60 } = require('./fa60');
function realIo(log) {
  const HID = require('node-hid'), look = require('./watch')(log); let serial = null, known = null, mark = null;
  const lib = () => (serial = serial || require('@serialport/bindings-cpp').autoDetect());
  return {
    log: (t, b) => log(t + (b ? ' ' + hexs(b) : '')),
    list: () => HID.devicesAsync(),
    air: require('./bt').make(log),
    sign: look && (() => { const s = look(); if (s !== mark) { mark = s; known = null; } return s; }),
    open: async (path, quiet) => {
      let h; try { h = await HID.HIDAsync.open(path, { nonExclusive: true }); } catch (e) { throw new DevError('busy', e.message); }
      return {
        write: async (b) => { if (!quiet) log('> ' + hexs(b)); return h.write([...b]); },
        read: async (ms) => { const r = await h.read(ms); if (r && r.length && ms > 1 && !quiet) log('< ' + hexs(r)); return r && r.length ? Buffer.from(r) : null; },
        setFeature: async (b) => { if (!quiet) log('F> ' + hexs(b)); return h.sendFeatureReport([...b]); },
        getFeature: async (id, len) => { let r; try { r = await h.getFeatureReport(id, len); } catch (e) { r = await h.getFeatureReport(id, 65); } if (!quiet) log('F< ' + hexs(r)); return Buffer.from(r); },
        descr: async () => Buffer.from(await h.getReportDescriptor()),
        close: () => h.close()
      };
    },
    // Список портов меняется только вместе с устройствами, поэтому между изменениями берём запомненный.
    ports: async () => { if (known) return known; const at = mark, r = (await lib().list()).map((p) => ({ path: p.path, vendorId: parseInt(p.vendorId || '0', 16), productId: parseInt(p.productId || '0', 16) })); if (look && r.length && at === mark && mark !== null) known = r; return r; },
    openPort: async (path, quiet) => {
      let p; try { p = await lib().open({ path, baudRate: 9600, dataBits: 8, stopBits: 1, parity: 'none', lock: true }); } catch (e) { known = null; throw e; }
      let buf = Buffer.alloc(0), wake = null, dead = false;
      (async () => { const b = Buffer.alloc(256); try { while (!dead) { const { bytesRead } = await p.read(b, 0, 256); buf = Buffer.concat([buf, b.subarray(0, bytesRead)]); if (wake) wake(); } } catch { dead = true; if (wake) wake(); } })();
      const settle = (ms) => new Promise((r) => { const t = setTimeout(() => { wake = null; r(); }, ms); wake = () => { clearTimeout(t); wake = null; r(); }; });
      return {
        write: async (b) => { if (!quiet) log('COM> ' + hexs(b)); buf = Buffer.alloc(0); await p.write(b); },
        // Ответ занимает 64 байта, но короткий хвост после паузы тоже считается ответом.
        read: async (ms) => { const end = Date.now() + ms; while (buf.length < 64 && Date.now() < end) { const had = buf.length; await settle(had ? 60 : end - Date.now()); if (had && buf.length === had) break; if (dead && !buf.length) break; } if (!buf.length) return null; const r = buf.subarray(0, 64); buf = buf.subarray(64); if (!quiet) log('COM< ' + hexs(r)); return Buffer.from(r); },
        close: async () => { dead = true; try { await p.close(); } catch { /* уже закрыт */ } }
      };
    }
  };
}
// Ритм музыки и цвета экрана: кадры считает отдельный процесс (live.js), здесь они уходят в клавиатуру.
class Live {
  constructor(dev) { this.dev = dev; this.want = null; this.text = ''; this.proc = null; this.h = null; this.path = ''; this.first = true; this.busy = false; this.sent = 0; this.falls = 0; }
  start(opt) {
    const text = JSON.stringify(opt); if (this.want && this.text === text) return; this.want = opt; this.text = text; this.first = true;
    if (!this.proc) this.spawn(); else this.proc.postMessage(opt); this.dev.io.log('Живая подсветка: ' + opt.live);
  }
  spawn() {
    const p = this.proc = this.dev.fork();
    p.on('message', (m) => { if (this.proc !== p) return; if (m.log) this.dev.io.log('Живая подсветка: ' + m.log); if (m.frame) this.frame(Buffer.from(m.frame)); });
    p.on('exit', () => { if (this.proc !== p) return; this.proc = null; this.dev.io.log('Живая подсветка остановилась'); if (this.want && this.falls++ < 3) setTimeout(() => { if (this.want && !this.proc) this.spawn(); }, 3000); });
    p.postMessage(this.want);
  }
  async shut() { const h = this.h; this.h = null; if (h) await h.close().catch(() => {}); }
  frame(f) {
    const kb = this.dev.dev.kb, via = kb.via; if (this.busy || !this.want) return; if (!via) { this.first = true; return; }
    if (Date.now() - this.sent < (via.productId === 0x8fff ? 95 : 60)) return; this.busy = true; this.sent = Date.now();
    this.dev.run('kb', async () => {
      if (!this.want || !kb.via) return;
      try {
        if (!this.h || this.path !== kb.via.path) { await this.shut(); this.path = kb.via.path; this.h = await this.dev.io.open(this.path, true); this.first = true; }
        if (this.first) { await this.h.write(packet(9)); await wait(30); this.first = false; }
        for (const p of chunks(0xf0, f, 6)) { await this.h.write(p); await wait(2); }
        this.count = (this.count || 0) + 1; let lit = 0; for (let i = 0; i < 324; i += 3) if (Math.max(f[i], f[i + 1], f[i + 2]) > 40) lit++; this.lit = Math.max(this.lit || 0, lit);
        if (Date.now() - (this.told || 0) > 20000) { this.dev.io.log(`Живая подсветка: кадров ${this.count}, ярких клавиш до ${this.lit}`); this.told = Date.now(); this.count = 0; this.lit = 0; }
      } catch (e) { this.dev.io.log('Живая подсветка: ' + e.message); this.first = true; await this.shut(); }
    }).finally(() => { this.busy = false; });
  }
  async stop() { if (!this.want) return; this.want = null; this.text = ''; this.falls = 0; const p = this.proc; this.proc = null; if (p) p.kill(); await this.shut(); }
}
// Чем подключено: rf = приёмник 2,4 ГГц, usb = кабель, bt = Bluetooth. cord = кабель вставлен, но связь идёт через приёмник.
const VID = { kb: [0x1a2c, [0x8fff]], ms: [0x1d57, [0xfa60]], fc: [0x32c2, [0x0027]], hs: [0x373b, [0x11cb]], a9: [0x373b, [0x10c9]], rp: [0x24ae, [0x2015]], s3: [0x1d57, [0xfa60]], rx: [0x1ea7, [0x0066]] };
// У наушников и мыши ATK один производитель, поэтому смотрим ещё и на номер устройства.
const OWN = { rx: (d) => /jomaa/i.test(d.product || ''), ms: (d) => !/\bv3\b/i.test(d.product || ''), s3: (d) => d.productId === 0xfa60 || /\bv3\b/i.test(d.product || ''), hs: (d) => d.productId === 0x11cb || d.productId === 0x11ca, a9: (d) => d.productId === 0x10c9 || (d.productId !== 0x11cb && d.productId !== 0x11ca && /a9|dragonfly/i.test(d.product || '')) };
const BT = { kb: /x98/i, ms: /shark ?x1\b|^x1\b/i, fc: /furycube|^a1\b|\bv45\b/i, hs: /n9 ?pro/i, a9: /dragonfly|atk ?a9|^a9 se/i, rp: /rapoo ?m50/i, s3: /shark ?v3\b|^v3\b/i, rx: /remax ?bt-?08/i };
const isBt = (d) => /00001812-0000|00001124-0000|bth(enum|le)/i.test(d.path || '');
// Кто из наших на связи по Bluetooth. Имена и номера сняты с настоящих устройств.
const AIR = { kb: (d) => /\bx98\b/i.test(d.name) || (d.vid === 0x1a2c && d.pid === 0xa034), ms: (d) => /^x1(-bt\d?)?$|shark ?x1\b/i.test(d.name.trim()), fc: (d) => /furycube|^a1 bt/i.test(d.name) || (d.vid === 0x32c2 && d.pid === 0x26), hs: (d) => /\bn9 ?pro/i.test(d.name), a9: (d) => /\ba9 ?se\b/i.test(d.name) || (d.vid === 0x373b && d.pid === 0x1135), rp: () => false, rx: (d) => /remax ?bt-?08/i.test(d.name) || (d.vid === 0x32a2 && d.pid === 0x6621), s3: (d) => /^v3([- ]?(bt\d?|mouse))?$|shark ?v3\b/i.test(d.name.trim()) };
function ways(all, id) {
  const [v, rf] = VID[id], o = { rf: false, usb: false, bt: false };
  for (const d of all) { if (isBt(d)) { if (BT[id].test(d.product || '') || (d.vendorId === v && !OWN[id])) o.bt = true; } else if (d.vendorId === v && (!OWN[id] || OWN[id](d))) { if (rf.includes(d.productId)) o.rf = true; else if (!/dongle|2\.4|wireless/i.test(d.product || '')) o.usb = true; } }
  return o;
}
class Devices {
  // emit(id, { found, on, bat, chg, wire, err, set }) отправляет в окно только изменения
  constructor(io, emit) {
    this.io = io; this.emit = emit; this.all = []; this.q = {}; this.last = {}; this.live = new Live(this); this.fork = null; this.synced = {}; this.next = {}; this.hold = {}; this.asked = {}; this.alive = {}; this.way = {}; this.mark = null; this.scanAt = 0; this.rush = 0; this.air = {}; this.airAt = 0;
    const hub = new Fa60(io), told = (id) => (ev) => { if (ev === 0x10) this.stage(id); this.next[id] = 0; if (ev === 0x10 || ev === 0x20) this.synced[id] = false; this.poke(id); }; hub.moved = () => { if (this.all.length) for (const id of ['ms', 's3']) { this.next[id] = 0; this.synced[id] = false; if (this.dev[id].match(this.all).length) this.poke(id); else this.gone(id, ways(this.all, id)); } };
    this.dev = { kb: new X98(io), ms: new X1(io, told('ms'), hub, 'ms'), s3: new V3(io, told('s3'), hub), rx: new Remax(), fc: new Furycube(io), hs: new Headset(io), a9: new A9(io), rp: new Rapoo() }; this.dev.a9.every = () => this.every || 60000;
  }
  // Кнопка DPI на самой мыши: сразу узнаём новую ступень, чтобы показать подсказку.
  stage(id) { const d = this.dev[id]; if (d.stage && this.alive[id]) this.run(id, async () => { await wait(60); this.emit(id, { dpi: await d.stage(this.all) }); }).catch(() => {}); }
  run(id, fn) { const p = (this.q[id] || Promise.resolve()).then(fn, fn); this.q[id] = p.catch(() => {}); return p; }
  tell(id, x) { const text = JSON.stringify(x); if (x.set || this.last[id] !== text) { if (!x.set) this.io.log(id + ' ' + text); if (!x.set) this.last[id] = text; this.emit(id, x); } }
  // Смотрим сюда каждые 0,7 с. Подключили или вынули: полный поиск сразу. Иначе опрашиваем только тех, чьё время пришло.
  async tick() {
    if (this.ticking) return; this.ticking = true;
    try {
      let s = null; if (this.io.sign) try { s = this.io.sign(); } catch { this.io.sign = null; }
      const now = Date.now(), moved = s !== null && this.mark !== null && s !== this.mark; if (s !== null) this.mark = s;
      if (moved) this.rush = now + 10000;
      if (moved || now - this.airAt > (now < this.rush ? 1400 : this.near && this.near() ? 3000 : 15000)) this.listen();
      // Windows показывает разделы устройства по очереди, поэтому после изменения ищем ещё несколько раз.
      if (moved || now - this.scanAt > (now < this.rush ? 1400 : s === null ? 3000 : 30000)) await this.scan(); else for (const id of Object.keys(this.dev)) if (this.due(id)) this.poke(id);
    } finally { this.ticking = false; }
  }
  // Bluetooth: список и заряд берём у Windows, самих устройств не касаемся.
  listen() {
    if (!this.io.air) return; this.airAt = Date.now(); let list; try { list = this.io.air(); } catch (e) { this.io.log('Bluetooth: ' + e.message); this.io.air = null; list = []; }
    for (const id of Object.keys(this.dev)) {
      const d = list.find((x) => x.on && AIR[id](x)), was = this.air[id], now = d ? { bat: d.bat } : null; if (JSON.stringify(was || null) === JSON.stringify(now)) continue;
      this.air[id] = now; if (!this.all.length) continue; if (this.dev[id].match(this.all).length) { this.next[id] = 0; this.poke(id); } else this.gone(id, ways(this.all, id));
    }
  }
  overAir(id, w) { const x = { found: true, on: true, only: true, link: 'bt', chg: false }; if (typeof this.air[id].bat === 'number') x.bat = this.air[id].bat; if (w.usb) x.cord = true; if (this.dev[id].airFirst) delete x.only; return x; }
  // Как часто спрашивать. Приёмники наушников, Furycube и A9 SE отвечают сами, без расхода батареи устройства.
  // X1, V3 и X98 отвечают по радио: часто спрашиваем, только пока окно открыто и вы за компьютером.
  gap(id) {
    const on = this.alive[id], open = !!(this.near && this.near()), here = open && !(this.away && this.away());
    if (!on && Date.now() < this.rush) return 800;
    if (id === 'rp' || id === 'rx') return 3600e3; if (id === 'hs') return open ? 3000 : 6000; if (id === 'fc' || id === 'a9') return open ? 2000 : 5000;
    if (!on) return open ? 3000 : 8000;
    if (id === 'kb' && this.live.want) return 9000;
    const m = id === 'ms' || id === 's3'; return here ? (m ? 4000 : 3000) : open ? (m ? 19000 : 9000) : this.every || 60000;
  }
  due(id) { return this.dev[id].match(this.all).length > 0 && (this.next[id] === 0 || Date.now() - (this.asked[id] || 0) >= this.gap(id)); }
  wake() { this.rush = Date.now() + 10000; this.scanAt = 0; this.airAt = 0; for (const id of Object.keys(this.dev)) this.next[id] = 0; }
  gone(id, w) { if (this.dev[id].reset) this.dev[id].reset(); const side = w.usb ? 'usb' : w.bt ? 'bt' : ''; this.synced[id] = false; this.alive[id] = false; this.next[id] = 0; this.tell(id, this.air[id] ? this.overAir(id, w) : side ? { found: true, on: false, only: true, link: side } : { found: false }); }
  async scan() {
    this.scanAt = Date.now(); this.all = await this.io.list(); if (!this.airAt) this.listen();
    // Вынутое устройство убираем сразу, не дожидаясь очереди обмена.
    for (const id of Object.keys(this.dev)) if (this.dev[id].match(this.all).length) this.poke(id); else { const w = ways(this.all, id); this.way[id] = JSON.stringify(w); this.gone(id, w); }
    return this.all;
  }
  poke(id) {
    this.busy = this.busy || {}; this.again = this.again || {};
    if (this.busy[id]) { this.again[id] = true; return; }
    this.busy[id] = true; this.run(id, () => this.look(id)).catch(() => {}).finally(() => { this.busy[id] = false; if (this.again[id]) { this.again[id] = false; this.poke(id); } });
  }
  async look(id) {
    const d = this.dev[id], here = d.match(this.all).length > 0, w = ways(this.all, id), side = w.usb ? 'usb' : w.bt ? 'bt' : '', key = JSON.stringify(w);
    // Сменился способ связи: спрашиваем устройство сразу, не дожидаясь очередной проверки.
    if (this.way[id] !== key) { this.way[id] = key; this.next[id] = 0; }
    if (!here) return this.gone(id, w);
    // Клавиатура на Bluetooth, а её приёмник остался в компьютере: показываем то подключение, где есть заряд.
    if (d.airFirst && this.air[id]) { this.alive[id] = false; this.next[id] = 1; this.asked[id] = Date.now(); return this.tell(id, this.overAir(id, w)); }
    if (!this.due(id)) return undefined; this.next[id] = 1;
    let st; try { st = await d.status(this.all); } catch (e) { this.io.log(id + ' состояние: ' + e.message); st = { found: true, on: false, err: e.code || 'fail' }; }
    const awake = st.awake; delete st.awake;
    st.link = st.wire || (id === 'hs' && w.usb) ? 'usb' : st.on || !side ? 'rf' : side; if (st.link === 'rf' && w.usb) st.cord = true; if (!st.on && st.link !== 'rf') st.only = true;
    // Пока шёл вопрос, устройство вынули: ответ уже не нужен.
    if (!d.match(this.all).length) return undefined;
    // Приёмник молчит, а Windows видит устройство по Bluetooth: показываем связь и заряд, настройки по нему недоступны.
    if (!st.on && this.air[id]) { this.alive[id] = false; this.synced[id] = false; this.asked[id] = Date.now(); return this.tell(id, this.overAir(id, w)); }
    // Сначала показываем устройство в списке, а настройки читаем следом.
    if (st.on && !this.alive[id]) this.tell(id, st);
    if (st.on && d.read && !this.synced[id]) {
      try { const set = await d.read(this.all); this.synced[id] = true; this.io.log(id + ' прочитано ' + JSON.stringify(set)); this.tell(id, { ...st, set }); } catch (e) { this.io.log(id + ' чтение: ' + e.message); if (!awake) st = { ...st, on: false, err: e.code || 'fail' }; }
    }
    if (st.on && this.hold[id]) { const h = this.hold[id]; delete this.hold[id]; for (const g of Object.keys(h)) { try { if (h[g].live && h[g].bright > 0) this.live.start(h[g]); else await d.write(this.all, g, h[g]); this.emit(id, { late: g }); } catch (e) { this.hold[id] = Object.assign({}, h, this.hold[id]); break; } } }
    // Одного пропущенного ответа мало: сразу переспрашиваем и только потом убираем из списка.
    const lost = this.alive[id] && !st.on && !st.only && st.err !== 'busy'; this.alive[id] = !!st.on; this.asked[id] = Date.now();
    if (!d.match(this.all).length) return undefined;
    if (lost) { setTimeout(() => { this.next[id] = 0; this.poke(id); }, 700); return undefined; }
    this.tell(id, st); return undefined;
  }
  // После неудачи клавиатура получит настройку сама, как только проснётся.
  write(id, group, data) {
    const d = this.dev[id]; if (!d) return Promise.resolve({ ok: false, err: 'none' });
    return this.run(id, async () => {
      try {
        // Устройство на Bluetooth: настройки по нему не записать, поэтому ничего и не отправляем.
        if (this.air[id] && !this.alive[id]) { const t = d.match(this.all).length ? await d.status(this.all).catch(() => null) : null; if (!t || !t.on) return { ok: false, err: 'bt' }; }
        if (d.read && !this.synced[id]) { const set = await d.read(this.all); this.synced[id] = true; this.tell(id, { found: true, on: true, set }); return { ok: false, err: 'fresh' }; }
        if (id === 'kb' && (group === 'light' || group === 'event')) {
          if (data.live && data.bright > 0) { const s = await d.status(this.all); if (!s.found) throw new DevError('none'); if (!s.on) throw new DevError('sleep'); if (this.hold.kb) delete this.hold.kb.light; this.live.start(data); return { ok: true }; }
          await this.live.stop();
        }
        await d.write(this.all, group, data); if (this.hold[id]) delete this.hold[id][group]; this.io.log(`${id}.${group} записано`); if (!this.alive[id]) { this.next[id] = 0; this.poke(id); } return { ok: true };
      } catch (e) {
        this.io.log(`${id}.${group} не записано: ${e.code || ''} ${e.message}`); this.next[id] = 0;
        if (id === 'kb' && group !== 'event' && e.code === 'sleep') (this.hold[id] = this.hold[id] || {})[group] = data;
        return { ok: false, err: e.code || 'fail' };
      }
    });
  }
  fresh(id) { this.synced[id] = false; this.next[id] = 0; if (this.all.length) this.poke(id); }
}
module.exports = { Devices, realIo, ways };
