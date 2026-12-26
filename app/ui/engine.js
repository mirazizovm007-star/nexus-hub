// Общая часть окна и фоновой работы: хранит настройки, записывает их в устройства, следит за зарядом.
// Работает и в окне, и без него: когда программа свёрнута к часам, окно выгружено из памяти.
window.NexEngine = async function NexEngine(App, hub, view) {
  const c = new App({}), IDS = ['kb', 'ms', 'fc', 'hs', 'a9', 'rp', 's3', 'rx'], NAME = { kb: 'X98', ms: 'X1', hs: 'N9 PRO', fc: 'Furycube A1', a9: 'A9 SE', rp: 'Rapoo M50 Plus', s3: 'V3', rx: 'BT-08' };
  let dead = false;
  c.state.link = {}; c.state.st = {};
  const saved = await hub.load();
  // До версии 0.3.0 эти настройки никуда не записывались, поэтому начинаем их с чистого листа.
  if (saved) { if (!saved.v3) { delete saved.locks; delete saved.bind; saved.v3 = true; } if (saved.tray) saved.tray = saved.tray.slice(0, 4); c.state = Object.assign({}, c.state, saved); }
  if (view.draw) c.state.dev = 'home';
  delete c.state.pop; if (c.state.netUp) { if (!c.state.netUp[0]) c.state.upEvery = 4; delete c.state.netUp; } if (hub.upCheck) { c.up = (what) => { c.setState({ up: Object.assign({}, c.state.up, { busy: true, err: '' }) }); return hub[what](true).then((u) => { c.setState({ up: Object.assign({ checked: true }, u, { pct: null }) }); return u; }); }; setTimeout(() => { if (!dead) hub.upCheck(false).then((u) => { const was = c.state.ver; c.setState({ up: u, ver: u.now }); if (was && was !== u.now) c.say(tr('Программа обновлена') + ': ' + u.now); }); }, 1500); }
  if (hub.winGet) { c.winGet = () => hub.winGet().then((wm) => { if (!dead) c.setState({ wm: wm || null }); }); let to = 0; c.winSet = (k, v) => { c.setState({ wm: Object.assign({}, c.state.wm, { [k]: v }) }); clearTimeout(to); to = setTimeout(() => hub.winSet(k, v).then((wm) => { if (!dead && wm) c.setState({ wm }); }), 250); }; }
  if (c.state.lang === 'uz') c.state.lang = 'uzc';
  const SKIP = ['up', 'pop', 'fk', 'ak', 'xs', 'copies', 'toast', 'idle', 'locked', 'sysLight', 'evTest', 'flash', 'link', 'st', 'rec', 'dev', 'mtab', 'ktab', 'xtab', 'ftab', 'htab', 'atab', 'rtab', 'vtab', 'vk', 'gtab', 'gk', 'rk', 'wm'];
  const W = { ru: ['Открыть', 'Выход', 'Программа работает здесь, возле часов.'], uz: ['Ochish', 'Chiqish', 'Dastur shu yerda, soat yonida ishlayapti.'], uzc: ['Очиш', 'Чиқиш', 'Дастур шу ерда, соат ёнида ишлаяпти.'], en: ['Open', 'Quit', 'The app keeps running here, near the clock.'] };
  const ERR = { bt: 'По Bluetooth виден только заряд. Для настройки подключите приёмник.', none: 'Устройство не подключено.', sleep: 'Устройство спит. Пошевелите мышь или нажмите клавишу и повторите.', busy: 'Устройство занято другой программой. Закройте её и повторите.', verify: 'Устройство не подтвердило запись. Попробуйте ещё раз.', layout: 'Незнакомый ответ устройства, запись отменена.', fresh: 'Показаны настройки из самого устройства. Измените нужное ещё раз.', fail: 'Устройство не подтвердило запись. Попробуйте ещё раз.' };
  const tr = (x) => { const i = ['en', 'uz', 'uzc'].indexOf(c.state.lang || 'ru'); return i < 0 || !App.TR[x] ? x : App.TR[x][i]; };
  const say = (x) => c.say(tr(x));

  // ---- запись в устройства: меняется только та группа, которую тронули, через 0,6 секунды
  let basis = null; const pend = {}, timers = {};
  const texts = () => { const g = App.groups(c.state), o = {}; for (const k in g) o[k] = JSON.stringify(g[k]); return o; };
  const keyList = (old, now, all) => {
    const out = [], gone = Object.keys(old).filter((k) => !now[k]);
    if (gone.some((k) => old[k].layer)) return [{ reset: 1 }, ...Object.values(now)];
    gone.forEach((k) => out.push({ layer: 0, src: old[k].src, to: old[k].src }));
    for (const k in now) if (all || JSON.stringify(now[k]) !== JSON.stringify(old[k])) out.push(now[k]);
    return out;
  };
  const status = (id, text) => c.setState({ st: Object.assign({}, c.state.st, { [id]: text }) });
  const send = async (k, all) => {
    const [id, group] = k.split('.'), now = App.groups(c.state)[k], j = JSON.stringify(now); pend[k] = j;
    const data = group === 'keys' ? { list: keyList(JSON.parse(basis[k]), now, all) } : now;
    if (group === 'keys' && !data.list.length) { basis[k] = j; delete pend[k]; return 'ok'; }
    status(id, 'Записываю'); const r = await hub.write(id, group, data);
    if (r.ok || (id === 'kb' && r.err === 'sleep')) { basis[k] = j; if (pend[k] === j) delete pend[k]; }
    if (r.ok) { status(id, 'Записано в устройство'); if (k === 'kb.light' && !c.state.lit) c.setState({ lit: true }); if (k === 'fc.dpi' || k === 'fc.btn') hub.fresh('fc'); if (k === 'a9.dpi') hub.fresh('a9'); return 'ok'; }
    status(id, 'Не записано'); return id === 'kb' && r.err === 'sleep' ? 'kbsleep' : r.err;
  };
  const tell = (e) => { if (e === 'kbsleep') say('Клавиатура спит. Настройка запишется сама, когда она проснётся.'); else if (e !== 'ok') say(ERR[e] || ERR.fail); };
  const watch = () => {
    const now = texts(); if (!basis) { basis = now; return; }
    for (const k in now) {
      if (now[k] === basis[k]) { if (timers[k]) { clearTimeout(timers[k]); delete timers[k]; } delete pend[k]; } else if (now[k] !== pend[k]) { pend[k] = now[k]; clearTimeout(timers[k]); timers[k] = setTimeout(() => { delete timers[k]; send(k).then(tell); }, 600); }
    }
  };
  c.saveAll = async (dev) => {
    const ks = Object.keys(basis).filter((k) => k.startsWith(dev + '.')); let bad = '';
    for (const k of ks) { clearTimeout(timers[k]); delete timers[k]; const r = await send(k, true); if (r !== 'ok') { bad = r; break; } }
    if (bad) tell(bad); else say('Записано в устройство');
  };
  let resumed = false;
  let evOld = view.evActive ? null : -1;
  const events = (v) => {
    // Ритм музыки и экрана считает программа, поэтому после запуска она продолжает его сама.
    const g = !resumed && c.state.link.kb && c.state.link.kb.on && !c.state.link.kb.only ? App.groups(c.state)['kb.light'] : null; if (g) { resumed = true; if (g.live && v.evNow < 0) hub.write('kb', 'light', g); }
    const on = c.state.lit && c.state.link.kb && c.state.link.kb.on && !c.state.link.kb.only ? v.evNow : -1, key = on < 0 ? -1 : on + JSON.stringify(v.evLight); if (key === evOld) return; const was = evOld; evOld = key;
    if (on >= 0) hub.write('kb', 'event', v.evLight); else if (was !== -1) hub.write('kb', 'light', App.groups(c.state)['kb.light']);
  };

  let wait = false, last = '', timer = 0, packed = null;
  const flush = () => { clearTimeout(timer); timer = 0; if (packed) { hub.save(packed[0], packed[1]); packed = null; } };
  const step = () => {
    wait = false; if (dead) return;
    const v = c.renderVals(); if (view.draw) view.draw(v, c);
    watch(); events(v);
    const s = {}; for (const k in c.state) if (!SKIP.includes(k)) s[k] = c.state[k];
    const lines = v.bats.map((b) => b.name + ': ' + b.p + (b.n === null ? '' : b.old ? (b.k === 'rx' ? ', ' + tr('последний известный заряд') : ', ' + tr('спит или выключено')) : b.chg ? ', ' + tr('заряжается') : ''));
    const tips = v.bats.map((b) => b.name + ': ' + b.p + (b.n === null ? '' : b.old ? (b.k === 'rx' ? ' 🕓' : ' 💤') : b.chg ? ' ⚡' : '')).join('\n') || tr('Нет подключённых устройств');
    const icons = v.trayNow.map((x) => ({ k: x.k, look: x.look, tip: tips })), j = JSON.stringify([s, lines, icons]);
    if (j !== last) { last = j; const w = W[s.lang || 'ru']; packed = [s, { icons, lines, open: w[0], quit: w[1], hidden: w[2] }]; clearTimeout(timer); timer = setTimeout(flush, 250); }
  };
  c.changed = () => { if (!wait && !dead) { wait = true; setTimeout(step, 16); } };
  hub.onState((d) => {
    if (dead) return;
    const o = {}; for (const k of ['copies', 'idle', 'locked', 'sysLight', 'up']) if (k in d) o[k] = d[k]; if ('upPct' in d) o.up = Object.assign({}, c.state.up, { pct: d.upPct }); c.setState(o);
    if ('lockFail' in d) { c.setState({ locks: c.state.locks.map((x, i) => (i === d.lockFail ? false : x)) }); say('Windows не разрешил отключить это сочетание.'); }
  });
  // Заряд напоминает о себе вспышкой на 8 секунд, а не перекрывает подсветку насовсем.
  const seen = Object.assign({}, c.state.lastBat); let flashOff = 0;
  const flash = (i) => { c.setState({ flash: i }); clearTimeout(flashOff); flashOff = setTimeout(() => c.setState({ flash: null }), 8000); };
  hub.onDevice((id, x) => {
    if (dead) return; if (!IDS.includes(id)) return; if (x.late) { status(id, 'Записано в устройство'); return; }
    const link = Object.assign({}, x); delete link.set;
    // Спящее устройство показывает последний известный заряд, но бледно.
    const kept = c.state.lastBat || {};
    if (link.on && typeof link.bat === 'number') { if (kept[id] !== link.bat) c.setState({ lastBat: Object.assign({}, kept, { [id]: link.bat }) }); } else if (link.found && typeof kept[id] === 'number') { link.bat = kept[id]; link.old = true; link.chg = false; }
    const before = seen[id], s = c.state;
    c.setState({ link: Object.assign({}, s.link, { [id]: link }) });
    if (link.on && !link.old && typeof link.bat === 'number') {
      seen[id] = link.bat;
      if (link.bat <= s.thr && !link.chg && (before === undefined || before > s.thr)) flash(0); else if (link.bat === 100 && before >= 90 && before < 100) flash(1);
      if (s.tray[1] && link.bat <= s.thr && !link.chg && (before === undefined || before > s.thr)) hub.notify(NAME[id] + ': ' + tr('Низкий заряд'), tr('Осталось') + ' ' + link.bat + '%. ' + tr('Пора зарядить устройство.'));
      if (s.tray[2] && link.bat === 100 && before >= 90 && before < 100) hub.notify(NAME[id] + ': ' + tr('Полный заряд'), tr('Устройство заряжено.'));
    }
    if (x.set && !Object.keys(timers).some((k) => k.startsWith(id + '.'))) {
      c.setState(c.take(id, x.set)); const now = texts(); for (const k in now) if (k.startsWith(id + '.') && k !== 'ms.btn') { if (basis) basis[k] = now[k]; delete pend[k]; }
    }
  });
  step();
  return { c, stop: () => { flush(); dead = true; clearTimeout(flashOff); for (const k in timers) clearTimeout(timers[k]); } };
};
