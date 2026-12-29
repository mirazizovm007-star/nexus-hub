'use strict';
// Запуск с подстраховкой: если новая версия после обновления не заработала, возвращает прежние файлы.
// Этот файл намеренно простой и ни от чего в программе не зависит.
const { app } = require('electron'), fs = require('fs'), path = require('path');
const dir = (!app.isPackaged && process.env.NEXUS_APPDIR) || __dirname, file = path.join(app.getPath('userData'), 'update-try.json'), LIMIT = (!app.isPackaged && Number(process.env.NEXUS_TRYMS)) || 90000;
const read = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const drop = () => { try { fs.unlinkSync(file); } catch { /* уже нет */ } };
const alive = (pid) => { try { process.kill(pid, 0); return pid !== process.pid; } catch { return false; } };
function put(to, data) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  try { fs.writeFileSync(to, data); } catch { fs.renameSync(to, `${to}.old${Date.now()}`); fs.writeFileSync(to, data); }
}
function restore(from, to) {
  const all = []; const walk = (d, rel) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const r = path.join(rel, e.name); if (e.isDirectory()) walk(path.join(d, e.name), r); else all.push(r); } }; walk(from, '');
  if (!all.includes('package.json')) throw new Error('нет прежних файлов');
  // Описание версии возвращается последним.
  for (const r of all.sort((a, b) => (a === 'package.json') - (b === 'package.json'))) put(path.join(to, r), fs.readFileSync(path.join(from, r)));
}
let undone = false;
function undo(t, why) {
  if (undone) return; undone = true; let ok = false; try { restore(t.keep, dir); ok = true; try { fs.rmSync(t.keep, { recursive: true, force: true }); } catch { /* останется лишняя папка */ } } catch (e) { why += '; ' + e.message; }
  try { fs.writeFileSync(path.join(path.dirname(file), 'update-back.json'), JSON.stringify({ ok, bad: t.to, back: t.from, why: String(why).slice(0, 500) })); } catch { /* сообщения не будет */ }
  drop(); if (ok) app.relaunch({ args: process.argv.slice(1).filter((x) => x !== '--hidden') }); app.exit(ok ? 0 : 1);
}
const t = process.argv.includes('--quit') ? null : read(file);
if (!t || typeof t.keep !== 'string' || (t.n > 0 && alive(t.pid))) require('./main');
else if (t.n > 0) undo(t, 'не запустилась');
else {
  try { fs.writeFileSync(file, JSON.stringify({ ...t, n: 1, pid: process.pid })); } catch { /* без подстраховки */ }
  const timer = setTimeout(() => { if (!global.NEXUS_OK) undo(t, 'не ответила'); }, LIMIT);
  global.NEXUS_FINE = () => { if (undone) return; global.NEXUS_OK = true; clearTimeout(timer); drop(); };
  try { require('./main'); } catch (e) { undo(t, e && e.stack || e); }
}
