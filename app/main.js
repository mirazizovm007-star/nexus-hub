// NEXUS HUB: окно, значок возле часов, уведомления, копии и поиск устройств.
// Связь с устройствами лежит в папке devices.
const { app, BrowserWindow, Tray, Menu, Notification, ipcMain, nativeTheme, utilityProcess, globalShortcut, net, nativeImage, dialog, shell, powerMonitor, screen } = require('electron');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');

const exeDir = path.dirname(process.execPath);
const root = process.env.NEXUS_ROOT || path.dirname(exeDir);
const portable = fs.existsSync(path.join(root, 'Копии'));
const copies = portable ? path.join(root, 'Копии') : path.join(app.getPath('userData'), 'Копии');
const settingsFile = path.join(app.getPath('userData'), 'settings.json');
const update = require('./update'); const appDir = (!app.isPackaged && process.env.NEXUS_APPDIR) || __dirname, version = JSON.parse(fs.readFileSync(path.join(appDir, 'package.json'), 'utf8')).version, upDir = path.join(portable ? root : app.getPath('userData'), 'Обновления');
const { Devices, realIo } = require('./devices'); const icon = require('./icon'); const { Mouse, macro } = require('./mouse'); const { Keys, APP } = require('./keys');
const { Feed } = require('./feed'), { History } = require('./history'), { Stats } = require('./stats'), { Probe } = require('./probe');
// Меньше памяти: без отдельного процесса видеокарты и лишних служб браузера.
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('js-flags', '--optimize-for-size --max-old-space-size=160');
app.commandLine.appendSwitch('in-process-gpu'); app.commandLine.appendSwitch('enable-features', 'NetworkServiceInProcess2');
app.commandLine.appendSwitch('disable-features', 'SpareRendererForSitePerProcess,HardwareMediaKeyHandling,MediaRouter,Translate,AutofillServerCommunication');
const NAMES = { kb: 'Attack Shark X98', ms: 'Attack Shark X1', hs: 'ATK N9 PRO', fc: 'Furycube A1', a9: 'ATK Dragonfly A9 SE', s3: 'Attack Shark V3', rp: 'Rapoo M50 Plus', rx: 'Remax BT-08' };
const COPY = /^(Копия|Автокопия) \d{4}-\d\d-\d\d \d\d-\d\d-\d\d$/;

let mouse = null, keys = null, win = null, quitting = false, state = {}, trayInfo = null, toldHidden = false, devices = null, menu = null, menuKey = '', back = null, evActive = false, leave = 0, feed = null, hist = null, stats = null, probe = null, sys = null, quick = null, osd = null, osdOff = 0, quickAt = 0, upBad = '', upHand = false, mini = null, fineT = 0, goNext = '', wasHere = false;
const trays = new Map();
const links = {};
const journal = []; let journalTimer = 0;
const saveJournal = () => { if (journal.length) try { fs.writeFileSync(path.join(portable ? root : app.getPath('userData'), 'Журнал.txt'), 'Обмен с устройствами, последние записи.\r\n\r\n' + journal.join('\r\n') + '\r\n'); } catch { /* файл открыт в другой программе */ } };
let lastLine = '';
const log = (t) => { if (t === lastLine) return; lastLine = t; journal.push(new Date().toTimeString().slice(0, 8) + ' ' + t); if (journal.length > 600) journal.splice(0, 200); if (!journalTimer) journalTimer = setTimeout(() => { journalTimer = 0; saveJournal(); }, 2000); };

const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const writeJson = (f, data) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + '.tmp', JSON.stringify(data, null, 1)); fs.renameSync(f + '.tmp', f); };
const good = (d) => d && typeof d === 'object' && !Array.isArray(d) && Array.isArray(d.dpis) && Array.isArray(d.ev);
const env = {};
const push = (data) => { for (const k of ['idle', 'locked', 'sysLight']) if (k in data) env[k] = data[k]; if (win && !win.isDestroyed()) win.webContents.send('state', data); if (back) back.state(data); };
const data = (name) => path.join(app.getPath('userData'), name), say3 = (ru, uzc, en) => ({ en, uzc }[state.lang] || ru);
const toDevice = (id, x) => { if (win && !win.isDestroyed()) win.webContents.send('device', id, x); if (back) back.device(id, x); };
const stamp = () => { const d = new Date(), z = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}-${z(d.getMinutes())}-${z(d.getSeconds())}`; };
const list = () => { try { return fs.readdirSync(copies).filter((f) => f.endsWith('.json') && COPY.test(f.slice(0, -5))).map((f) => f.slice(0, -5)).sort((a, b) => b.split(' ').slice(1).join(' ').localeCompare(a.split(' ').slice(1).join(' '))).map((name) => ({ name })); } catch { return []; } };
const saveCopy = (kind, data) => { writeJson(path.join(copies, `${kind} ${stamp()}.json`), data); return list(); };

// Обновление из программы не меняет сам .exe, поэтому ярлыки и список программ Windows берут значок из отдельного файла.
function fixIcons() {
  if (process.platform !== 'win32' || !app.isPackaged) return;
  const ico = path.join(__dirname, 'icon.ico'), exe = process.execPath.toLowerCase(), menuDir = path.join(app.getPath('appData'), 'Microsoft'), name = 'NEXUS HUB.lnk';
  for (const f of [path.join(app.getPath('desktop'), name), path.join(menuDir, 'Windows', 'Start Menu', 'Programs', name), path.join(menuDir, 'Internet Explorer', 'Quick Launch', 'User Pinned', 'TaskBar', name)]) {
    try { if (!fs.existsSync(f)) continue; const l = shell.readShortcutLink(f); if (l.target.toLowerCase() === exe && (l.icon || '').toLowerCase() !== ico.toLowerCase()) log('Значок ярлыка ' + (shell.writeShortcutLink(f, 'update', { target: l.target, icon: ico, iconIndex: 0 }) ? 'обновлён' : 'не обновлён') + ': ' + path.basename(path.dirname(f))); } catch (e) { log('Ярлык: ' + e.message); }
  }
  const { execFile } = require('child_process'), key = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\NEXUS HUB', hide = { windowsHide: true };
  execFile('reg', ['query', key, '/v', 'InstallLocation'], hide, (e, out) => { if (!e && String(out).toLowerCase().includes(path.dirname(exe))) execFile('reg', ['add', key, '/v', 'DisplayIcon', '/t', 'REG_SZ', '/d', ico, '/f'], hide, () => execFile('reg', ['add', key, '/v', 'DisplayVersion', '/t', 'REG_SZ', '/d', version, '/f'], hide, () => {})); });
}
// Обновление: берётся из выпусков на GitHub, из папки «Обновления» или из выбранного файла. Само ставится, только если так выбрано в настройках.
const REPO = 'https://github.com/mirazizovm007-star/nexus-hub/releases/', FEED = (!app.isPackaged && process.env.NEXUS_FEED) || REPO, STAMP = /^[0-9a-f]{64}$/;
let upNow = null, upBusy = false, upTold = '';
const upTell = (u, err) => { upNow = u || null; return { now: version, next: u ? u.version : null, news: u ? u.news : null, err: err || '' }; };
const part = (x) => x && typeof x.file === 'string' && x.file.startsWith(FEED + 'download/') && Number.isInteger(x.size) && x.size > 0 && x.size < 400e6 && STAMP.test(x.sha256);
async function upNet(skip) {
  const r = await net.fetch(FEED + 'latest/download/version.json', { cache: 'no-store', signal: AbortSignal.timeout(20000) });
  if (r.status === 404) throw Object.assign(new Error('выпусков нет'), { code: 'empty' }); if (!r.ok) throw new Error('ответ ' + r.status);
  const m = JSON.parse((await r.text()).slice(0, 100000)); if (!m || !/^\d+\.\d+\.\d+$/.test(m.version) || !part(m.update) || !part(m.setup)) throw new Error('непонятный ответ');
  return m.version !== skip && update.newer(m.version, version) ? { version: m.version, news: m.news && typeof m.news === 'object' ? m.news : {}, net: true, full: m.electron !== process.versions.electron, update: m.update, setup: m.setup } : null;
}
async function upCheck(_e, online) {
  // Версию, от которой отказались вручную, снова покажем, только если её ищут кнопкой.
  const skip = _e && online && upHand ? '' : upBad; let local = update.find(upDir, version); if (local && local.version === skip) local = null; if (!online) return upTell(upNow && upNow.net && !(local && update.newer(local.version, upNow.version)) ? upNow : local);
  let far = null, err = ''; try { far = await upNet(skip); } catch (e) { log('Проверка обновлений: ' + e.message); err = e.code === 'empty' ? 'empty' : 'net'; }
  const best = far && !(local && !update.newer(far.version, local.version)) ? far : local; return upTell(best, best ? '' : err);
}
// Когда проверять самим: при запуске, раз в день, раз в неделю, раз в месяц или только вручную.
const upMark = (o) => { try { fs.writeFileSync(upFile(), JSON.stringify({ ...readJson(upFile()), ...o })); } catch { /* в другой раз */ } }, upFile = () => data('update.json'), PERIOD = [0, 1, 7, 30];
async function upAuto(start) {
  const n = Number.isInteger(state.upEvery) ? state.upEvery : 1, last = (readJson(upFile()) || {}).last || 0, gone = Date.now() - last;
  if (!(n in PERIOD) || (n === 0 ? !start : gone >= 0 && gone < PERIOD[n] * 864e5)) return;
  const u = await upCheck(null, true); if (u.err === 'net') return;
  if (u.next && state.upMode < 2 && upNow && upNow.net && !upNow.full && !upBusy) {
    // Скачиваем заранее, ставим потом: сами или по кнопке.
    const n = upNow; upBusy = true; try { await upLoad(n.update, path.join(upDir, `nexus-hub-${n.version}-update.zip`)); log('Обновление скачано заранее: ' + n.version); upNow = update.find(upDir, version) || n; } catch (e) { log('Обновление не скачано: ' + e.message); return; } finally { upBusy = false; push({ upPct: null }); }
  }
  upMark({ last: Date.now() }); if (u.err) return; push({ up: u }); if (state.upMode === 0 && upNow && upNow.file) return;
  if (u.next && upTold !== u.next) { upTold = u.next; const w = say3(['Есть новая версия', 'Нажмите, чтобы установить.'], ['Янги версия бор:', 'Ўрнатиш учун босинг.'], ['New version available:', 'Click to install.']); note(`${w[0]} ${u.next}`, w[1], 'up', 'about'); }
}
// Сама ставит обновление, когда окно закрыто, пять минут никто не трогал компьютер и нет игры на весь экран.
function upTick() {
  if (state.upMode !== 0 || state.upEvery === 4 || upBusy || quitting || quick || (win && !win.isDestroyed() && win.isVisible())) return;
  if (!upNow || upNow.net || !upNow.file || upNow.version === upBad) return; if (powerMonitor.getSystemIdleTime() < ((!app.isPackaged && Number(process.env.NEXUS_IDLE)) || 300)) return;
  if (state.noGame !== false && sys.screen() > 0) return; log('Обновление ставится само: ' + upNow.version); upInstall(null, true);
}
// Итог прошлого обновления: сообщаем в колокольчик и не предлагаем версию, которая не запустилась.
function upReport() {
  const rec = readJson(upFile()) || {}, back = readJson(data('update-back.json')); upBad = rec.bad || ''; upHand = !!rec.hand;
  if (back) {
    try { fs.unlinkSync(data('update-back.json')); } catch { /* в другой раз */ }
    if (!back.hand) { log('Возврат версии: ' + back.why); upBad = back.bad; upHand = false; try { fs.unlinkSync(path.join(upDir, `nexus-hub-${upBad}-update.zip`)); } catch { /* скачивалась не сюда */ } const w = say3([`Возвращена версия ${version}`, `${back.bad} не запустилась. Настройки не пострадали. Эту версию программа больше не предложит.`], [`${version} версияси қайтарилди`, `${back.bad} ишга тушмади. Созламалар сақланган. Дастур бу версияни бошқа таклиф қилмайди.`], [`Version ${version} restored`, `${back.bad} did not start. Your settings are safe. This version will not be offered again.`]); note(w[0], w[1], 'back', 'about'); }
  } else if (rec.ver !== version && wasHere) { const n = JSON.parse(fs.readFileSync(path.join(appDir, 'package.json'), 'utf8')).news || {}; note(`${say3('Обновлено до', 'Янгиланди:', 'Updated to')} ${version}`, n[state.lang || 'ru'] || n.ru || '', 'ok', 'about'); }
  upMark({ ver: version, bad: upBad, hand: upHand });
}
// Прежняя версия из папки «Обновления».
const upOld = () => { try { const n = fs.readdirSync(upDir).filter((f) => /^Прежняя версия \d+\.\d+\.\d+ /.test(f) && f.split(' ')[2] !== version && fs.existsSync(path.join(upDir, f, 'package.json'))).sort((a, b) => (a.slice(-19) < b.slice(-19) ? 1 : -1))[0]; return n ? { dir: path.join(upDir, n), version: n.split(' ')[2] } : null; } catch { return null; } };
async function upBack() {
  const o = upOld(); if (!o || upBusy) return false; upBusy = true;
  try { if (good(state)) saveCopy('Автокопия', state); update.swap(o.dir, appDir, path.join(upDir, `Прежняя версия ${version} ${stamp()}`)); fs.writeFileSync(data('update-back.json'), JSON.stringify({ hand: true })); upMark({ bad: version, hand: true }); log(`Возврат вручную ${version} -> ${o.version}`); leaveApp(true); return true; } catch (e) { log('Возврат не удался: ' + e.message); upBusy = false; return false; }
}
async function upLoad(x, to) {
  const r = await net.fetch(x.file, { cache: 'no-store', signal: AbortSignal.timeout(1800e3) }); if (!r.ok || !r.body) throw Object.assign(new Error('ответ ' + r.status), { code: 'net' });
  fs.mkdirSync(path.dirname(to), { recursive: true }); const sum = crypto.createHash('sha256'), f = fs.openSync(to + '.part', 'w'); let n = 0, told = 0;
  try { for await (const b of r.body) { n += b.length; if (n > x.size) break; sum.update(b); fs.writeSync(f, b); if (Date.now() - told > 300) { told = Date.now(); push({ upPct: Math.floor(n / x.size * 100) }); } } } finally { fs.closeSync(f); }
  if (n !== x.size || sum.digest('hex') !== x.sha256) { fs.unlinkSync(to + '.part'); throw Object.assign(new Error('файл скачан не полностью или изменён'), { code: 'load' }); }
  fs.renameSync(to + '.part', to); return to;
}
const leaveApp = (again, hide) => setTimeout(() => { quitting = true; if (again) app.relaunch({ args: [...process.argv.slice(1).filter((x) => x !== '--hidden'), ...(hide ? ['--hidden'] : [])] }); app.quit(); }, 700);
async function upInstall(_e, self) {
  const u = upNow; if (!u) return upTell(null, 'bad'); if (upBusy) return { now: version, next: u.version, news: u.news, busy: true }; upBusy = true;
  try {
    if (u.net && u.full) { const f = await upLoad(u.setup, path.join(app.getPath('temp'), `NEXUS-HUB-${u.version}-Setup.exe`)), bad = await shell.openPath(f); if (bad) throw new Error(bad); leaveApp(false); return { now: version, next: u.version, done: true }; }
    const file = u.net ? await upLoad(u.update, path.join(upDir, `nexus-hub-${u.version}-update.zip`)) : u.file;
    if (good(state)) saveCopy('Автокопия', state); const keep = path.join(upDir, `Прежняя версия ${version} ${stamp()}`), r = update.install(file, appDir, keep);
    try { fs.writeFileSync(data('update-try.json'), JSON.stringify({ from: version, to: r.version, keep, n: 0 })); } catch { /* без подстраховки */ }
    log(`Обновление ${version} -> ${r.version}, файлов ${r.count}`);
    leaveApp(true, self === true); return { now: version, next: r.version, done: true };
  } catch (e) { log('Обновление не установлено: ' + e.message); const again = upTell(self === true ? null : u, e.code === 'write' ? 'write' : e.code === 'bad' ? 'bad' : e.code === 'load' ? 'load' : 'net'); return again; } finally { upBusy = false; push({ upPct: null }); }
}

function autoCopy() {
  if (!good(state) || !(state.auto && state.auto[0])) return;
  const today = stamp().slice(0, 10);
  if (!list().some((c) => c.name.startsWith('Автокопия ' + today))) push({ copies: saveCopy('Автокопия', state) });
}

// Пока окно закрыто, ту же работу (запись, вспышки, уведомления, значки) ведёт фоновый движок без окна.
let App = null;
function parts() { if (!App) { const w = { hub: null }, code = (f) => fs.readFileSync(path.join(__dirname, 'ui', f), 'utf8'); new Function('window', 'DCLogic', code('logic.js') + '\n' + code('engine.js'))(w, class { constructor(p) { this.props = p || {}; this.state = {}; } setState(o) { this.state = Object.assign({}, this.state, typeof o === 'function' ? o(this.state) : o); if (this.changed) this.changed(); } }); App = w; } return App; }
async function startBack() {
  if (back || quitting) return;
  const w = parts(), me = { state() {}, device() {}, stop() {} }; back = me;
  w.hub = { load: async () => (good(state) ? JSON.parse(JSON.stringify(state)) : null), save: saveState, notify: note, say: (t, k) => feed.add(t, '', k), osd: showOsd, write: writeTo, fresh: (id) => devices.fresh(id), onState: (cb) => { me.state = cb; }, onDevice: (cb) => { me.device = cb; } };
  const e = await w.NexEngine(w.NexApp, w.hub, { evActive }); me.stop = e.stop;
  if (back !== me) { e.stop(); return; }
  me.state({ ...env, fore: hist.fore }); for (const id of Object.keys(links)) me.device(id, links[id]);
}
function stopBack() { if (back) { const b = back; back = null; b.stop(); } }
const writeTo = (id, group, data) => { if (id === 'kb' && (group === 'event' || group === 'light')) evActive = group === 'event'; return devices.write(String(id), String(group), data); };
function saveState(data, info) {
  if (!good(data)) return;
  state = data; if (info && Array.isArray(info.lines) && Array.isArray(info.icons)) trayInfo = info;
  const text = JSON.stringify(state); if (text !== savedText) { savedText = text; try { writeJson(settingsFile, state); } catch (e) { console.error(e.message); } }
  if (info && info.quick) { mini = info.quick; if (quick && !quick.isDestroyed()) quick.webContents.send('mini', mini); }
  // Экран или фоновая работа ожили: новая версия считается рабочей.
  if (global.NEXUS_FINE && !fineT) fineT = setTimeout(() => global.NEXUS_FINE(), (!app.isPackaged && Number(process.env.NEXUS_FINEMS)) || 15000);
  updateTray(); setLocks(); helper(); mouse.stats(state.stat === true); devices.every = [30, 60, 300, 600][state.ic && state.ic.every] * 1000 || 60000;
  if (process.platform === 'win32' && state.tray) { const opt = { args: ['--hidden'] }; if (app.getLoginItemSettings(opt).openAtLogin !== !!state.tray[3]) app.setLoginItemSettings({ openAtLogin: !!state.tray[3], ...opt }); }
}
// Свои действия кнопок и скорость для Rapoo.
const helper = () => { const n = [1, 3, 5][state.loop]; if (mouse) mouse.apply(state.rp, state.macs, n); if (keys) keys.apply(state.rx, state.macs, n); };
// Точный заряд Rapoo не сообщает: напоминаем о батарейке через 10 месяцев, не чаще раза в неделю.
function cell() {
  const rp = state.rp || {}, t = Date.parse(rp.bat), f = path.join(app.getPath('userData'), 'rapoo.json'), last = (readJson(f) || {}).last || 0; if (!links.rp || !links.rp.found || !(Date.now() - t > 300 * 864e5) || (Date.now() - last < 7 * 864e5 && Date.now() >= last)) return;
  const w = { en: ['Rapoo M50 Plus: battery', 'The battery is over 10 months old, it may be time to replace it.'], uzc: ['Rapoo M50 Plus: батарейка', 'Батарейка қўйилганига 10 ойдан ошди, алмаштириш вақти келган бўлиши мумкин.'] }[state.lang] || ['Rapoo M50 Plus: батарейка', 'Батарейке больше 10 месяцев, возможно, пора заменить.']; note(w[0], w[1], 'low', 'dev:rp'); try { writeJson(f, { last: Date.now() }); } catch { /* напомним ещё раз */ }
}
let savedText = '';
// Расход памяти пишется в журнал при открытии окна и после его выгрузки.
const memory = (when) => setTimeout(() => { const m = app.getAppMetrics(), sum = (k) => Math.round(m.reduce((n, x) => n + (x.memory[k] || 0), 0) / 1024); log(`Память ${when}: ${sum('privateBytes') || sum('workingSetSize')} МБ, процессов ${m.length}`); }, 8000);

function show() { clearTimeout(leave); if (!win) { create(); return; } win.show(); if (win.isMinimized()) win.restore(); win.focus(); }

// Важное сообщение: и в угол экрана, и под колокольчик.
function note(title, text, kind, go) {
  feed.add(title, text, kind, go); if (!Notification.isSupported()) return;
  const n = new Notification({ title: String(title).slice(0, 120), body: String(text).slice(0, 300), icon: path.join(__dirname, 'icon.png') });
  n.on('click', () => { show(); if (go) { if (win && !win.isDestroyed() && !win.webContents.isLoading()) push({ go }); else goNext = go; } }); n.show();
}
// Маленькие окна: быстрое окно у часов и подсказка на экране. Живут, только пока видны.
const small = (file, opt) => { const w = new BrowserWindow({ frame: false, show: false, resizable: false, minimizable: false, maximizable: false, fullscreenable: false, skipTaskbar: true, alwaysOnTop: true, backgroundColor: mini ? mini.bg : '#0e0e0e', title: 'NEXUS HUB', webPreferences: { preload: path.join(__dirname, 'mini.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false }, ...opt }); w.loadFile(path.join(__dirname, 'ui', file)); w.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); w.webContents.on('will-navigate', (e) => e.preventDefault()); return w; };
function flipQuick(area) {
  if (quick) { quick.destroy(); return; } if (Date.now() - quickAt < 350) return; if (!mini) { show(); return; }
  const real = !!(area && area.width), w = quick = small('quick.html', { width: 372, height: 320 }), at = screen.getDisplayNearestPoint(real ? { x: area.x, y: area.y } : screen.getCursorScreenPoint()).workArea;
  w.place = (h) => { h = Math.max(120, Math.min(at.height - 24, Math.ceil(h))); const mid = real ? area.x + area.width / 2 : at.x + at.width, low = !real || area.y > at.y + at.height / 2; w.setBounds({ x: Math.round(Math.max(at.x + 12, Math.min(at.x + at.width - 384, mid - 186))), y: Math.round(low ? at.y + at.height - h - 12 : at.y + 12), width: 372, height: h }); if (!w.isVisible()) { w.show(); w.focus(); } };
  w.on('blur', () => { if (!w.isDestroyed()) w.destroy(); }); w.on('closed', () => { quickAt = Date.now(); if (quick === w) quick = null; });
}
function showOsd(x) {
  if (!x || typeof x !== 'object' || sys.screen() === 2) return; clearTimeout(osdOff); const text = { ...x, vars: mini ? mini.vars : '' };
  if (!osd || osd.isDestroyed()) { osd = small('osd.html', { width: 330, height: 96, focusable: false }); osd.setIgnoreMouseEvents(true); osd.setAlwaysOnTop(true, 'screen-saver'); osd.on('closed', () => { osd = null; }); }
  osd.next = text; osd.webContents.send('mini', text); osdOff = setTimeout(() => { if (osd && !osd.isDestroyed()) osd.destroy(); }, 1900);
}
const sized = (w, h, wide) => { if (w === quick) w.place(h); else if (w === osd) { const at = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea, x = Math.max(180, Math.min(520, Math.ceil(Number(wide) || 0))); w.setBounds({ x: Math.round(at.x + (at.width - x) / 2), y: Math.round(at.y + at.height - h - 64), width: x, height: Math.ceil(h) }); if (!w.isVisible()) w.showInactive(); } };

// Значки возле часов: у каждого устройства свой или один общий. Картинки рисует окно, здесь они только показываются.
const light = () => nativeTheme.shouldUseDarkColorsForSystemIntegratedUI === false;
function updateTray() {
  const icons = !state.tray || state.tray[0] ? (trayInfo && trayInfo.icons.length ? trayInfo.icons : [{ k: 'one', look: null, tip: 'NEXUS HUB' }]) : [];
  for (const [k, t] of trays) if (!icons.some((x) => x.k === k)) { t.destroy(); trays.delete(k); }
  const lines = trayInfo ? trayInfo.lines : [], key = JSON.stringify([lines, trayInfo && trayInfo.open]), fresh = key !== menuKey; menuKey = key;
  if (fresh || !menu) menu = Menu.buildFromTemplate([...lines.map((label) => ({ label, enabled: false })), { type: 'separator' }, { label: trayInfo ? trayInfo.open : 'Открыть', click: show }, { label: trayInfo ? trayInfo.quit : 'Выход', click: () => { quitting = true; app.quit(); } }]);
  for (const x of icons) {
    const text = JSON.stringify(x); let t = trays.get(x.k); if (t && t.last === text) { if (fresh) t.setContextMenu(menu); continue; }
    let img; if (x.look) { img = nativeImage.createEmpty(); for (const [size, scaleFactor] of icon.SIZES) img.addRepresentation({ scaleFactor, width: size, height: size, buffer: icon.draw(x.look, size) }); } else img = nativeImage.createFromPath(path.join(__dirname, 'icon.png')).resize({ width: 16 });
    if (!t) { const me = t = new Tray(img); t.on('click', (_e, b) => flipQuick(b && b.width ? b : me.getBounds())); t.on('double-click', show); trays.set(x.k, t); } else t.setImage(img);
    t.last = text; t.setToolTip(String(x.tip).slice(0, 120)); t.setContextMenu(menu);
  }
}

async function findDevices() {
  try {
    const all = await devices.scan();
    if (portable) {
      const h = (n) => (n || 0).toString(16).padStart(4, '0').toUpperCase();
      const rows = [...new Set(all.map((d) => `VID ${h(d.vendorId)}  PID ${h(d.productId)}  ${d.manufacturer || '-'} | ${d.product || '-'} | раздел ${h(d.usagePage)}:${h(d.usage)} | интерфейс ${d.interface}`))].sort();
      const text = 'Подключённые устройства ввода.\r\n\r\n' + rows.join('\r\n') + '\r\n', f = path.join(root, 'Устройства.txt');
      if (!fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== text) fs.writeFileSync(f, text);
    }
  } catch (e) { log('Поиск устройств не удался: ' + e.message); }
}

// Сочетания блокирует сама программа, пока работает: клавиатура этого не умеет.
// В копиях до версии 0.3.0 блокировки и назначения были пробными: их не восстанавливаем.
const old3 = (d) => { if (!d.v3) { delete d.locks; delete d.bind; delete d.tray; d.v3 = true; } return d; };
const LOCKS = [[1, 'Alt+F4'], [2, 'Alt+Tab']];
function setLocks() {
  for (const [i, combo] of LOCKS) {
    const want = !!(state.locks && state.locks[i]), have = globalShortcut.isRegistered(combo);
    if (want && !have) { let ok = false; try { ok = globalShortcut.register(combo, () => {}); } catch { /* занято Windows */ } if (!ok) push({ lockFail: i }); } else if (!want && have) globalShortcut.unregister(combo);
  }
}

function create() {
  win = new BrowserWindow({ width: 1280, height: 826, minWidth: 900, minHeight: 640, useContentSize: true, frame: false, backgroundColor: '#0b121c', show: false, title: 'NEXUS HUB', icon: path.join(__dirname, 'icon.png'), webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, v8CacheOptions: 'code' } });
  win.loadFile(path.join(__dirname, 'ui', 'index.html'));
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.on('close', (e) => {
    if (quitting || !trays.size) return;
    if (state.closeTo === 1) { e.preventDefault(); win.hide(); setTimeout(() => { quitting = true; app.quit(); }, 400); return; }
    // Окно прячется сразу, а через 4 секунды, когда запись закончена, выгружается из памяти.
    e.preventDefault(); win.hide(); clearTimeout(leave); leave = setTimeout(() => { if (win && !win.isDestroyed() && !win.isVisible() && trays.size) { const w = win; win = null; w.destroy(); startBack(); memory('без окна'); } }, 4000);
    if (!toldHidden && trayInfo) { toldHidden = true; note('NEXUS HUB', trayInfo.hidden); }
  });
  const me = win; win.on('closed', () => { if (win === me) { win = null; app.quit(); } });
}

if (!app.requestSingleInstanceLock() || process.argv.includes('--quit')) app.quit();
else {
  app.on('second-instance', (_e, argv) => { if (argv.includes('--quit')) { quitting = true; app.quit(); } else show(); });
  app.on('before-quit', (e) => {
    quitting = true; const live = devices && devices.live && devices.live.want; if (!live) return;
    // Без программы живая подсветка замрёт, поэтому оставляем обычный постоянный цвет.
    e.preventDefault(); const end = () => app.quit(), t = setTimeout(end, 2000); devices.write('kb', 'light', { mode: 7, bright: live.bright, speed: 3, dir: 0, color: live.color }).finally(() => { clearTimeout(t); end(); });
  }); app.on('will-quit', () => { if (feed) feed.flush(); if (hist) hist.flush(); if (stats && state.stat) stats.poll(); if (global.NEXUS_FINE && trayInfo) global.NEXUS_FINE(); if (mouse) mouse.stop(); if (keys) keys.stop(); globalShortcut.unregisterAll(); saveJournal(); });
  app.on('window-all-closed', () => { if (!trays.size && !back) app.quit(); });
  app.whenReady().then(() => {
    app.setAppUserModelId(process.platform === 'win32' ? process.execPath : 'uz.nexus.hub');
    Menu.setApplicationMenu(null);
    const saved = readJson(settingsFile); state = good(saved) ? saved : {}; wasHere = good(saved); if (good(state) && !Number.isInteger(state.upMode)) state.upMode = 2; sys = require('./sys')(log);
    feed = new Feed(data('messages.json'), (v) => push({ feed: v }));
    hist = new History(data('history.json'), (fore) => push({ fore }), (id, bat, h) => { if (state.dayWarn === false) return; const n = NAMES[id] || id, k = Math.max(1, Math.round(h)), w = say3([`${n}: заряда осталось на день`, `Сейчас ${bat}%, хватит примерно на ${k} ч.`], [`${n}: қувват бир кунга қолди`, `Ҳозир ${bat}%, тахминан ${k} соатга етади.`], [`${n}: about a day of charge left`, `${bat}% now, enough for about ${k} h.`]); note(w[0], w[1], 'low', 'hist'); }); setInterval(() => hist.tick(), 1800e3);
    ipcMain.on('say', (_e, t, k) => feed.add(t, '', String(k || ''))); ipcMain.on('feed', (_e, w) => (w === 'clear' ? feed.clear() : feed.read()));
    ipcMain.handle('hist', (_e, id) => ({ list: hist.series(String(id)), fore: hist.fore[String(id)] || null })); ipcMain.on('osd', (_e, x) => showOsd(x));
    ipcMain.on('miniReady', (e) => { const w = BrowserWindow.fromWebContents(e.sender); if (w && w === quick) e.sender.send('mini', mini); else if (w && w === osd && osd.next) e.sender.send('mini', osd.next); });
    ipcMain.on('miniSize', (e, h, wide) => { const w = BrowserWindow.fromWebContents(e.sender); if (w && !w.isDestroyed() && h > 0 && h < 2000) sized(w, h, wide); });
    ipcMain.on('miniDo', (e, x) => { const w = BrowserWindow.fromWebContents(e.sender); if (!w || w !== quick || !x) return; if (x.open) { w.destroy(); show(); } else if (x.shut) w.destroy(); else push({ cmd: x }); });
    ipcMain.handle('upOld', () => { const o = upOld(); return o ? o.version : ''; }); ipcMain.handle('upBack', upBack);
    ipcMain.handle('load', () => (good(state) ? state : null));
    ipcMain.on('save', (_e, data, info) => saveState(data, info)); ipcMain.handle('evActive', () => evActive);
    ipcMain.on('ready', (e) => { if (!win || e.sender !== win.webContents) return; stopBack(); memory('с окном'); push({ copies: list(), ...env, feed: feed.view(), fore: hist.fore, ...(goNext ? { go: goNext } : {}) }); goNext = ''; for (const id of Object.keys(links)) win.webContents.send('device', id, links[id]); for (const id of ['ms', 'fc', 'hs', 'a9', 's3']) devices.fresh(id); findDevices(); });
    ipcMain.on('win', (_e, w) => { if (!win) return; if (w === 'min') win.minimize(); else if (w === 'max') win.isMaximized() ? win.unmaximize() : win.maximize(); else if (w === 'close') win.close(); });
    ipcMain.on('notify', (_e, t, b, k, go) => note(t, b, k, go));
    ipcMain.handle('upCheck', upCheck); ipcMain.handle('upInstall', upInstall);
    setTimeout(() => update.clean(appDir), 5000); setTimeout(fixIcons, 3000); setTimeout(() => upAuto(true), (!app.isPackaged && Number(process.env.NEXUS_UPWAIT)) || 15e3); setInterval(() => upAuto(false), 3600e3); setTimeout(() => { upReport(); if (!upNow) upCheck(null, false); }, 3000); setInterval(upTick, (!app.isPackaged && Number(process.env.NEXUS_UPTICK)) || 60e3); setTimeout(() => update.tidy(upDir, version), 100e3);
    // Установленная копия: номер версии в списке программ Windows.
    if (process.platform === 'win32' && fs.existsSync(path.join(exeDir, 'Uninstall.exe'))) execFile('reg', ['add', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\NEXUS HUB', '/v', 'DisplayVersion', '/d', version, '/f'], { windowsHide: true }, () => {});
    ipcMain.handle('copySave', (_e, data) => (good(data) ? saveCopy('Копия', data) : list()));
    ipcMain.handle('copyRead', (_e, name) => { if (!COPY.test(name)) return null; const d = readJson(path.join(copies, name + '.json')); return good(d) ? old3(d) : null; });
    ipcMain.handle('copyPick', async () => { const r = await dialog.showOpenDialog(win, { defaultPath: copies, properties: ['openFile'], filters: [{ name: 'NEXUS HUB', extensions: ['json'] }] }); if (r.canceled) return null; const d = readJson(r.filePaths[0]); return good(d) ? old3(d) : null; });
    ipcMain.on('copyDir', () => { fs.mkdirSync(copies, { recursive: true }); shell.openPath(copies); });
    const io = process.env.NEXUS_SIM && !app.isPackaged ? require(process.env.NEXUS_SIM) : realIo(log);
    mouse = new Mouse(log, io.mouse); keys = new Keys(log, io.keys); helper();
    ipcMain.handle('pickApp', async () => { const r = await dialog.showOpenDialog(win, { defaultPath: path.join(process.env.ProgramData || app.getPath('home'), 'Microsoft', 'Windows', 'Start Menu', 'Programs'), properties: ['openFile', 'dontAddToRecent', 'noResolveAliases'], filters: [{ name: 'Windows', extensions: ['exe', 'lnk'] }] }); return r.canceled || !APP.test('run:' + r.filePaths[0]) ? null : r.filePaths[0]; });
    ipcMain.handle('winGet', () => mouse.get()); ipcMain.handle('winSet', (_e, k, v) => mouse.set(String(k), v));
    devices = new Devices(io, (id, x) => { if (!x.set && !x.late && !x.dpi) { links[id] = x; hist.add(id, x); } if (id === 'rp') mouse.present(x.found); if (id === 'rx' && !x.set) keys.present(x.found); toDevice(id, x); });
    ipcMain.handle('write', (_e, id, group, data) => writeTo(id, group, data));
    probe = new Probe(io, () => devices.all, () => { try { return io.air ? io.air() : []; } catch { return []; } }, log);
    ipcMain.handle('probeList', () => probe.list()); ipcMain.handle('probeRun', (_e, key) => { let t = 0; return probe.run(String(key), (!app.isPackaged && Number(process.env.NEXUS_PROBE)) || 30000, (n) => { if (Date.now() - t > 250) { t = Date.now(); push({ heard: n }); } }); }); ipcMain.on('probeStop', () => probe.stop());
    ipcMain.handle('probeSave', async (_e, seen, look) => {
      const text = probe.text(seen); if (!text) return ''; const name = `NEXUS ${probe.last.name.replace(/[^\p{L}\d ._-]/gu, ' ').trim().slice(0, 60)}.txt`; if (look) { const f = path.join(app.getPath('temp'), name); fs.writeFileSync(f, text); shell.openPath(f); return f; }
      const q = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), name), filters: [{ name: 'NEXUS HUB', extensions: ['txt'] }] }); if (q.canceled || !q.filePath) return ''; fs.writeFileSync(q.filePath, text); return q.filePath;
    });
    stats = new Stats(data('stats.json'), () => mouse.tally(), (id) => !!(links[id] && links[id].on), (id) => { const q = id === 'ms' ? state : state[id]; return (q && Array.isArray(q.dpis) && q.dpis[q.stage]) || 0; }); setInterval(() => { if (state.stat === true) stats.poll(); }, 30e3);
    ipcMain.handle('stats', () => { if (state.stat === true) stats.poll(); return stats.days; }); ipcMain.handle('statsClear', () => { stats.clear(); return stats.days; });
    ipcMain.handle('playMacro', (_e, m) => sys.play(macro(m, 1), () => !!(win && !win.isDestroyed() && win.isFocused())));
    devices.near = () => !!(win && !win.isDestroyed() && win.isVisible());
    devices.away = () => powerMonitor.getSystemIdleTime() >= 60;
    ipcMain.on('fresh', (_e, id) => devices.fresh(String(id)));
    if (!app.isPackaged) global.TRAYS = trays;
    devices.fork = () => utilityProcess.fork(path.join(__dirname, 'devices', 'live.js'), [], { serviceName: 'NEXUS HUB', stdio: 'ignore', execArgv: ['--max-old-space-size=48'] });
    env.sysLight = light(); nativeTheme.on('updated', () => push({ sysLight: light() }));
    if (process.argv.includes('--hidden') && good(state) && (!state.tray || state.tray[0])) { updateTray(); startBack(); findDevices(); memory('без окна'); } else create();
    setTimeout(autoCopy, 4000); setInterval(autoCopy, 3600e3); setTimeout(cell, 20e3); setInterval(cell, 3600e3); findDevices(); setInterval(() => devices.tick().catch((e) => log('Опрос устройств: ' + e.message)), 700); powerMonitor.on('resume', () => devices.wake()); powerMonitor.on('unlock-screen', () => devices.wake());
    let idle = false;
    setInterval(() => { const now = powerMonitor.getSystemIdleTime() >= 300; if (now !== idle) { idle = now; push({ idle }); } }, 5000);
    powerMonitor.on('lock-screen', () => push({ locked: true })); powerMonitor.on('unlock-screen', () => push({ locked: false }));
  });
}
