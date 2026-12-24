'use strict';
// Живая подсветка X98: ритм музыки и цвета экрана. Работает отдельным процессом и только пока режим включён.
// Считает кадр (по три байта цвета на светодиод) и отдаёт его основной программе.
const LEDS = require('./leds.json');
const port = process.parentPort, sim = !!process.env.NEXUS_SIM && process.env.NEXUS_LIVE_SIM === '1';
const COLS = 18; let opt = { live: 'music', rgb: null, bright: 5, speed: 3 }, source = null, bad = 0, last = null;
const say = (t) => port.postMessage({ log: t });

// ---- звук: то, что играет на компьютере (WASAPI, режим loopback)
const guid = (t) => { const p = t.split('-'), b = Buffer.alloc(16); b.writeUInt32LE(parseInt(p[0], 16), 0); b.writeUInt16LE(parseInt(p[1], 16), 4); b.writeUInt16LE(parseInt(p[2], 16), 6); Buffer.from(p[3] + p[4], 'hex').copy(b, 8); return b; };
let com = null;
function comLib() {
  if (com) return com;
  const k = require('koffi'), ole = k.load('ole32.dll'), P = {};
  const proto = (name, args) => (P[name] = P[name] || k.proto(`int32 __stdcall ${name}(void *self${args})`));
  const call = (o, i, p, ...a) => k.call(k.decode(k.decode(o, 'void *'), i * 8, 'void *'), p, o, ...a);
  ole.func('int32 __stdcall CoInitializeEx(void *r, uint32 f)')(null, 0);
  com = { k, call, proto, create: ole.func('int32 __stdcall CoCreateInstance(const uint8 *cls, void *outer, uint32 ctx, const uint8 *iid, _Out_ void **out)'), free: ole.func('void __stdcall CoTaskMemFree(void *p)') };
  return com;
}
const ok = (hr, what) => { if (hr < 0) throw new Error(what + ' 0x' + (hr >>> 0).toString(16)); };
function openSound() {
  const { k, call, proto, create, free } = comLib(), own = [], done = () => { for (const o of own.reverse()) { try { call(o, 2, proto('Release', '')); } catch { /* уже закрыт */ } } };
  try {
    let o = [null]; ok(create(guid('BCDE0395-E52F-467C-8E3D-C4579291692E'), null, 23, guid('A95664D2-9614-4F35-A746-DE8DB63617E6'), o), 'звук'); const list = o[0]; own.push(list);
    o = [null]; ok(call(list, 4, proto('GetDefault', ', int flow, int role, _Out_ void **dev'), 0, 0, o), 'устройство звука'); const dev = o[0]; own.push(dev);
    o = [null]; ok(call(dev, 3, proto('Activate', ', const uint8 *iid, uint32 ctx, void *par, _Out_ void **out'), guid('1CB9AD4C-DBFA-4C32-B178-C2F568A703B2'), 23, null, o), 'поток'); const client = o[0]; own.push(client);
    o = [null]; ok(call(client, 8, proto('GetMix', ', _Out_ void **fmt'), o), 'формат'); const fmt = o[0], ch = k.decode(fmt, 2, 'uint16'), rate = k.decode(fmt, 4, 'uint32'), bits = k.decode(fmt, 14, 'uint16');
    const hr = call(client, 3, proto('Init', ', int share, uint32 flags, int64 dur, int64 per, void *fmt, void *ses'), 0, 0x20000, 2000000, 0, fmt, null); free(fmt); ok(hr, 'запуск'); if (bits !== 32) throw new Error('формат звука ' + bits);
    o = [null]; ok(call(client, 14, proto('Service', ', const uint8 *iid, _Out_ void **out'), guid('C8ADBD64-E71E-48A0-A4DE-185C395CD317'), o), 'захват'); const cap = o[0]; own.push(cap);
    ok(call(client, 10, proto('Start', '')), 'старт'); say(`звук: ${rate} Гц, каналов ${ch}`);
    const next = proto('Next', ', _Out_ uint32 *n'), get = proto('GetBuf', ', _Out_ void **data, _Out_ uint32 *n, _Out_ uint32 *flags, void *a, void *b'), rel = proto('RelBuf', ', uint32 n');
    return { rate, read: (push) => {
      for (let i = 0; i < 60; i++) {
        const n = [0]; ok(call(cap, 5, next, n), 'чтение'); if (!n[0]) return;
        const d = [null], c = [0], f = [0]; ok(call(cap, 3, get, d, c, f, null, null), 'чтение');
        if (c[0]) { if (f[0] & 2 || !d[0]) for (let j = 0; j < c[0]; j++) push(0); else { const a = k.decode(d[0], k.array('float', c[0] * ch)); for (let j = 0; j < c[0]; j++) { let s = 0; for (let q = 0; q < ch; q++) s += a[j * ch + q]; push(s / ch); } } }
        ok(call(cap, 4, rel, c[0]), 'чтение');
      }
    }, close: () => { try { call(client, 11, proto('Stop', '')); } catch { /* уже закрыт */ } done(); } };
  } catch (e) { done(); throw e; }
}
const simSound = () => { let t = 0; return { rate: 48000, read: (push) => { for (let i = 0; i < 2400; i++, t++) push(Math.sin(t * 2 * Math.PI * 110 / 48000) * 0.5 * Math.abs(Math.sin(t / 9000)) + Math.sin(t * 2 * Math.PI * 3000 / 48000) * 0.2); }, close: () => {} }; };

const N = 2048, ring = new Float32Array(N), re = new Float64Array(N), im = new Float64Array(N), hann = Float64Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (N - 1))); let head = 0;
const push = (v) => { ring[head] = v; head = (head + 1) % N; };
function fft() {
  for (let i = 0; i < N; i++) { re[i] = ring[(head + i) % N] * hann[i]; im[i] = 0; }
  for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { const t = re[i]; re[i] = re[j]; re[j] = t; } }
  for (let len = 2; len <= N; len <<= 1) { const a = -2 * Math.PI / len, h = len >> 1; for (let i = 0; i < h; i++) { const c = Math.cos(a * i), s = Math.sin(a * i); for (let j = i; j < N; j += len) { const x = re[j + h] * c - im[j + h] * s, y = re[j + h] * s + im[j + h] * c; re[j + h] = re[j] - x; im[j + h] = im[j] - y; re[j] += x; im[j] += y; } } }
}
const level = new Float64Array(COLS); let peak = 1, quiet = 0;
function bands(rate) {
  fft(); const out = new Float64Array(COLS), lo = 45, hi = 12000; let top = 0;
  for (let b = 0; b < COLS; b++) {
    const a = Math.max(1, Math.round(lo * (hi / lo) ** (b / COLS) * N / rate)), z = Math.max(a + 1, Math.round(lo * (hi / lo) ** ((b + 1) / COLS) * N / rate)); let m = 0;
    for (let i = a; i < z; i++) m = Math.max(m, Math.hypot(re[i], im[i])); out[b] = m * (1 + b / COLS * 2.5); top = Math.max(top, out[b]);
  }
  quiet = top < 0.05 ? quiet + 1 : 0; peak = Math.max(peak * 0.995, top, 1.5);
  const fall = 0.03 + opt.speed * 0.03;
  for (let b = 0; b < COLS; b++) { const v = top < 0.05 ? 0 : Math.min(1, Math.max(0, 1 + Math.log10(Math.max(1e-6, out[b] / peak)) / 1.7)); level[b] = Math.max(v, level[b] - fall); }
}

// ---- экран: уменьшенная картинка главного монитора
const SW = 108, SH = 36;
function openScreen() {
  const k = require('koffi'), u = k.load('user32.dll'), g = k.load('gdi32.dll');
  const getDC = u.func('void *__stdcall GetDC(void *w)'), relDC = u.func('int __stdcall ReleaseDC(void *w, void *dc)'), size = u.func('int __stdcall GetSystemMetrics(int i)');
  const mk = g.func('void *__stdcall CreateCompatibleDC(void *dc)'), bmp = g.func('void *__stdcall CreateCompatibleBitmap(void *dc, int w, int h)'), sel = g.func('void *__stdcall SelectObject(void *dc, void *o)'), mode = g.func('int __stdcall SetStretchBltMode(void *dc, int m)');
  const blt = g.func('bool __stdcall StretchBlt(void *d, int x, int y, int w, int h, void *s, int sx, int sy, int sw, int sh, uint32 op)'), bits = g.func('int __stdcall GetDIBits(void *dc, void *b, uint32 st, uint32 n, _Out_ uint8 *out, _Inout_ uint8 *info, uint32 use)'), delO = g.func('bool __stdcall DeleteObject(void *o)'), delDC = g.func('bool __stdcall DeleteDC(void *dc)');
  const s0 = getDC(null), mem = mk(s0), b = bmp(s0, SW, SH); relDC(null, s0); mode(mem, 3); const free = sel(mem, b);
  const info = Buffer.alloc(64); info.writeUInt32LE(40, 0); info.writeInt32LE(SW, 4); info.writeInt32LE(-SH, 8); info.writeUInt16LE(1, 12); info.writeUInt16LE(32, 14); const px = Buffer.alloc(SW * SH * 4);
  say(`экран: ${size(0)}×${size(1)}`);
  return { shot: () => { const s = getDC(null); if (!s) throw new Error('экран недоступен'); const good = blt(mem, 0, 0, SW, SH, s, 0, 0, size(0), size(1), 0xcc0020); relDC(null, s); if (!good) throw new Error('экран недоступен'); sel(mem, free); const n = bits(mem, b, 0, SH, px, Buffer.from(info), 0); sel(mem, b); if (!n) throw new Error('экран не читается'); return px; }, close: () => { sel(mem, free); delO(b); delDC(mem); } };
}
const simScreen = () => ({ shot: () => { const p = Buffer.alloc(SW * SH * 4); for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) { const i = (y * SW + x) * 4; if (x < SW / 2) p[i + 2] = 255; else p[i] = 255; } return p; }, close: () => {} });

const hue = (x) => { const h = x * 5.33, f = (n) => { const q = (n + h) % 6; return 255 * (1 - Math.max(0, Math.min(q, 4 - q, 1))); }; return [f(5), f(3), f(1)]; };
let seen = 0, expo = 1, toldAt = 0;
const smooth = new Float64Array(LEDS.length * 3);
function frame() {
  const out = Buffer.alloc(324), gain = 0.2 + 0.8 * (opt.bright - 1) / 4;
  if (opt.live === 'music') {
    source.read(push); bands(source.rate);
    if (quiet > 150) { quiet = 0; const s = sim ? simSound() : openSound(); source.close(); source = s; } // тишина: вдруг звук ушёл на другие колонки
    for (const [i, x, row] of LEDS) { const v = level[Math.min(COLS - 1, Math.floor(x * COLS))] * 6 - (5 - row), a = Math.max(0.08, Math.min(1, v)) * gain, c = opt.rgb || hue(x); for (let j = 0; j < 3; j++) out[i * 3 + j] = Math.round(c[j] * a); }
  } else {
    const p = source.shot(), keep = Math.max(0, 0.85 - opt.speed * 0.15);
    // Сначала средний цвет под каждой клавишей, потом общая автояркость: тёмный экран не гасит клавиатуру.
    const raw = LEDS.map(([, x, row]) => { const x0 = Math.max(0, Math.min(SW - 6, Math.round(x * SW) - 3)), s = [0, 0, 0]; for (let y = row * 6; y < row * 6 + 6; y++) for (let q = x0; q < x0 + 6; q++) { const o = (y * SW + q) * 4; s[0] += p[o + 2]; s[1] += p[o + 1]; s[2] += p[o]; } const m = (s[0] + s[1] + s[2]) / 3; return s.map((v) => Math.max(0, Math.min(255, (m + (v - m) * 1.6) / 36))); });
    const top = Math.max(...raw.map((c) => Math.max(...c))); seen = Math.max(seen, top); expo += ((top < 6 ? 1 : Math.min(6, 235 / top)) - expo) * 0.2;
    LEDS.forEach(([i], n) => { for (let j = 0; j < 3; j++) { const w = 255 * Math.min(1, raw[n][j] * expo / 255) ** 1.5, t = n * 3 + j; smooth[t] = smooth[t] * keep + w * (1 - keep); out[i * 3 + j] = Math.round(smooth[t] * gain); } });
    if (Date.now() - toldAt > 20000) { say('самое яркое место экрана ' + Math.round(seen) + ' из 255'); toldAt = Date.now(); seen = 0; }
  }
  return out;
}
const open = () => (opt.live === 'music' ? (sim ? simSound() : openSound()) : sim ? simScreen() : openScreen());
let kind = '', sentAt = 0;
function tick() {
  let pause = 46;
  try {
    if (kind !== opt.live) { if (source) source.close(); source = null; kind = ''; level.fill(0); source = open(); kind = opt.live; }
    const f = frame(); bad = 0; if (!last || !f.equals(last) || Date.now() - sentAt > 700) { last = f; sentAt = Date.now(); port.postMessage({ frame: f }); }
  } catch (e) { if (source) { try { source.close(); } catch { /* уже закрыт */ } } source = null; kind = ''; if (!bad++) say('ошибка: ' + e.message); pause = 2000; }
  setTimeout(tick, pause);
}
let going = false;
port.on('message', (e) => { opt = Object.assign({}, opt, e.data); last = null; if (!going) { going = true; tick(); } });
