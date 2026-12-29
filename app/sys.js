'use strict';
// Небольшие вопросы к Windows: занят ли экран игрой, и проигрывание макроса для проверки.
module.exports = (log) => {
  let quns = null, key = null, w = null, dead = process.platform !== 'win32';
  const load = () => { if (dead || quns) return !dead; try { const k = require('koffi'), s = k.load('shell32.dll'), u = k.load('user32.dll'); quns = s.func('int32_t __stdcall SHQueryUserNotificationState(_Out_ int32_t *v)'); w = { front: u.func('intptr_t __stdcall GetForegroundWindow()'), rect: u.func('int __stdcall GetWindowRect(intptr_t h, _Out_ int32_t *r)'), style: u.func('int32_t __stdcall GetWindowLongW(intptr_t h, int i)'), mon: u.func('intptr_t __stdcall MonitorFromWindow(intptr_t h, uint32_t f)'), info: u.func('int __stdcall GetMonitorInfoW(intptr_t m, _Inout_ int32_t *i)'), cls: u.func('int __stdcall GetClassNameW(intptr_t h, uint8_t *b, int n)') };
    key = u.func('void __stdcall keybd_event(uint8_t vk, uint8_t scan, uint32_t flags, uintptr_t extra)'); } catch (e) { dead = true; log('Вопросы к Windows недоступны: ' + e.message); } return !dead; };
  // 0 = свободно, 1 = программа на весь экран, 2 = игра, которая забрала экран целиком
  // Ответу Windows «занято» верить нельзя: его даёт и обычная накладка видеокарты. Поэтому смотрим сами: переднее окно без рамки закрывает весь экран.
  const full = () => { const h = w.front(); if (!h) return false; const b = Buffer.alloc(128), n = w.cls(h, b, 63), name = b.toString('utf16le', 0, n * 2); if (/^(Progman|WorkerW|Shell_TrayWnd|Windows\.UI\.Core\.CoreWindow|XamlExplorerHostIslandWindow)$/.test(name)) return false; const a = new Int32Array(4), m = new Int32Array(10); m[0] = 40; if (!w.rect(h, a) || !w.info(w.mon(h, 2), m)) return false; return (w.style(h, -16) & 0xc00000) !== 0xc00000 && a[0] <= m[1] && a[1] <= m[2] && a[2] >= m[3] && a[3] >= m[4]; };
  const screen = () => { if (!load()) return 0; try { const v = [0]; if (quns(v) !== 0) return 0; return v[0] === 3 ? 2 : v[0] === 4 || full() ? 1 : 0; } catch { return 0; } };
  const EXT = (v) => (v >= 0x21 && v <= 0x2e) || (v >= 0x5b && v <= 0x5d) || (v >= 0xa6 && v <= 0xb7) || v === 0x6f || v === 0x90 || v === 0xa3 || v === 0xa5;
  let playing = false;
  // Пока окно программы впереди. Окно ушло назад: остановка, все нажатые клавиши отпускаются.
  const play = async (steps, front) => { if (playing || !load()) return false; playing = true; const down = new Set(); try { for (const [up, vk, ms] of steps) { if (ms) await new Promise((r) => setTimeout(r, ms)); if (!front()) break; key(vk, 0, (EXT(vk) ? 1 : 0) | (up ? 2 : 0), 0); if (up) down.delete(vk); else down.add(vk); } } finally { for (const vk of down) key(vk, 0, (EXT(vk) ? 1 : 0) | 2, 0); playing = false; } return true; };
  return { screen, play, full };
};
