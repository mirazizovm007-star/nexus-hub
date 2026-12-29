// Колокольчик, история заряда, статистика, проверка кнопок, правка макросов, обновления и «нет в списке».
window.NexMore = (App, c) => {
  const hub = window.hub || {}, DAY = 864e5, z = (n) => String(n).padStart(2, '0');
  const NAME = { kb: 'Attack Shark X98', ms: 'Attack Shark X1', hs: 'ATK N9 PRO', fc: 'Furycube A1', a9: 'ATK Dragonfly A9 SE', s3: 'Attack Shark V3', rp: 'Rapoo M50 Plus', rx: 'Remax BT-08' };
  const ICON = { low: ['M4 8h13v8H4zM20 11v2M7 11v2', '#ffb238'], full: ['M13 3 5 14h6l-1 7 8-11h-6z', '#4c9dff'], ok: ['m5 12 5 5 9-10', '#1fd08c'], up: ['M12 4v10m0 0-4-4m4 4 4-4M5 19h14', 'var(--ct)'], err: ['M12 7v6M12 17h.010M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18', '#ff6b79'], back: ['M5 12a7 7 0 1 0 2-5M5 4v4h4', '#ffb238'], info: ['M12 11v6M12 7h.010M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18', 'var(--mut)'] };
  const WD = { ru: ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'], uzc: ['Як', 'Ду', 'Се', 'Чо', 'Па', 'Жу', 'Ша'], en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] };
  const start = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); }, key = (t) => { const d = new Date(t); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };
  const at = (o) => c.setState(o), num = (n, lang) => Math.round(n).toLocaleString(lang === 'en' ? 'en-US' : 'ru-RU');
  // Проверка кнопок: слушаем обычные события окна, только пока открыта эта вкладка.
  const T = { on: '', n: {}, dbl: {}, down: {}, up: {}, last: {}, wheel: [0, 0], move: [], hz: 0, top: 0, drawn: 0, timer: 0 };
  const paint = () => { if (T.timer) return; T.timer = setTimeout(() => { T.timer = 0; T.drawn = Date.now(); at({ _t: T.drawn }); }, Math.max(0, 140 - (Date.now() - T.drawn))); };
  const reset = () => { Object.assign(T, { n: {}, dbl: {}, down: {}, up: {}, last: {}, wheel: [0, 0], move: [], hz: 0, top: 0 }); at({ _t: Date.now() }); };
  const H = {
    // Человек не успевает нажать второй раз быстрее 60 мс: такое второе нажатие делает изношенная кнопка.
    mousedown: (e) => { const b = e.button, t = e.timeStamp; if (T.last[b] !== undefined && (t - T.last[b] < 60 || (T.up[b] !== undefined && t - T.up[b] < 25))) T.dbl[b] = (T.dbl[b] || 0) + 1; T.last[b] = t; T.down[b] = true; T.n[b] = (T.n[b] || 0) + 1; if (b === 1 || b > 2) e.preventDefault(); paint(); },
    mouseup: (e) => { T.up[e.button] = e.timeStamp; T.down[e.button] = false; if (e.button > 2) e.preventDefault(); paint(); },
    wheel: (e) => { T.wheel[e.deltaY < 0 ? 0 : 1]++; paint(); },
    pointerrawupdate: (e) => {
      const l = e.getCoalescedEvents ? e.getCoalescedEvents() : []; for (const x of l.length ? l : [e]) T.move.push(x.timeStamp); const now = T.move[T.move.length - 1]; while (T.move.length && now - T.move[0] > 400) T.move.shift();
      const span = now - T.move[0]; if (span > 250) { T.hz = (T.move.length - 1) / span * 1000; if (T.hz > T.top) T.top = T.hz; paint(); }
    }
  };
  const listen = (dev) => { if (T.on === dev) return; if (T.on) for (const k in H) removeEventListener(k, H[k], true); const was = T.on; T.on = dev; if (dev) { for (const k in H) addEventListener(k, H[k], { capture: true, passive: k === 'wheel' }); if (was !== dev) Object.assign(T, { n: {}, dbl: {}, down: {}, up: {}, last: {}, wheel: [0, 0], move: [], hz: 0, top: 0 }); } };
  // Макросы: правим черновик, в мышь или клавиатуру он попадает по кнопке «Сохранить».
  const CODE = App.CODE, UN = App.UN;
  const whole = (list) => { const down = [], out = []; for (const [u, up, ms] of list) { if (up && !down.includes(u)) continue; if (!up && down.includes(u)) continue; if (up) down.splice(down.indexOf(u), 1); else down.push(u); out.push([u, up ? 1 : 0, Math.max(0, Math.min(1200, Math.round(ms) || 0))]); } for (const u of down.reverse()) out.push([u, 1, 20]); return out.slice(0, 40); };
  let adding = null;
  const addKey = () => {
    if (adding) { adding(); return; }
    const f = (e) => { e.preventDefault(); e.stopPropagation(); const u = CODE[e.code]; adding(); if (!u) return; const s = c.state, l = (s._md || s.macs[s.mac] || []).slice(), i = Number.isInteger(s._ms) && s._ms < l.length ? s._ms + 1 : l.length; if (l.length > 38) return; l.splice(i, 0, [u, 0, l.length ? 30 : 0], [u, 1, 30]); at({ _md: l, _ms: i + 1 }); };
    adding = () => { removeEventListener('keydown', f, true); adding = null; at({ _ma: false }); }; addEventListener('keydown', f, true); if (document.activeElement) document.activeElement.blur(); at({ _ma: true });
  };
  let histFor = '', statAt = 0, drag = -1, oldAsked = false, clock = 0;
  const loadHist = (k) => { if (!hub.hist) return; hub.hist(k).then((x) => at({ _hs: { k, ...x } })); };
  const loadStat = () => { if (hub.stats) hub.stats().then((x) => at({ _st: x || {} })); };
  const probeStop = () => { clearInterval(clock); if (hub.probeStop) hub.probeStop(); };
  const probeGo = () => {
    const p = c.state._pb, sel = p && p.list.find((x) => x.key === p.sel); if (!sel) return; const seen = { move: false, click: false, side: false, dpi: false }, from = Date.now(); let base = 0, asked = 0; at({ heard: 0 });
    const upd = (o) => { if (c.state._pb) at({ _pb: { ...c.state._pb, ...o } }); }, mark = (k) => { if (!seen[k]) { seen[k] = true; upd({ seen: { ...seen } }); } };
    const f = { mousedown: (e) => { mark(e.button > 2 ? 'side' : 'click'); if (e.button > 2 || e.button === 1) e.preventDefault(); }, mousemove: () => mark('move'), wheel: () => mark('click') }; for (const k in f) addEventListener(k, f[k], true);
    clearInterval(clock); clock = setInterval(() => { const left = Math.max(0, 30 - Math.floor((Date.now() - from) / 1000)), heard = c.state.heard || 0; if (left < 26 && !asked) { asked = 1; base = heard; } if (asked && heard > base) mark('dpi'); upd({ left }); }, 500);
    upd({ step: 1, left: 30, seen: { ...seen } }); hub.probeRun(sel.key).then((res) => { clearInterval(clock); for (const k in f) removeEventListener(k, f[k], true); if (c.state._pb) upd(res ? { step: 2, res, seen: { ...seen } } : { step: 0 }); });
  };
  return (v, { s, dev, tr, home, isDev, tb, pop }) => {
    const lang = s.lang || 'ru', hhmm = (t) => { const d = new Date(t); return z(d.getHours()) + ':' + z(d.getMinutes()); }, date = (t) => { const d = new Date(t); return z(d.getDate()) + '.' + z(d.getMonth() + 1); }, wd = (t) => (WD[lang] || WD.ru)[new Date(t).getDay()], today = start(Date.now());
    const on = (k) => { const l = s.link[k] || {}; return !!(l.found && (l.on || l.only || l.err === 'busy')); }, tog = (name, sub, k, inv) => { const val = inv === undefined ? !!s[k] : s[k] !== false; return { name: tr(name), sub: tr(sub), on: val, flip: () => at({ [k]: !val }) }; };
    const out = {};
    // ---- колокольчик
    const feed = s.feed || { list: [], seen: 0 }, bell = pop === 'bell', seen = bell ? s._seen || 0 : feed.seen, days = [];
    if (bell) for (const x of feed.list) { const d = start(x.t), name = d === today ? tr('Сегодня') : d === today - DAY || d === start(today - 1) ? tr('Вчера') : wd(x.t) + ' ' + date(x.t), q = ICON[x.k] || ICON.info; let g = days.find((y) => y.name === name); if (!g) days.push(g = { name, items: [] }); g.items.push({ a: x.a, b: x.b, time: hhmm(x.t), d: q[0], c: q[1], cls: (x.t > seen ? 'new' : '') + (x.go ? ' go' : ''), pick: () => { if (x.go) c.go(x.go); } }); }
    const fresh = feed.list.filter((x) => x.t > feed.seen).length;
    Object.assign(out, { bellOn: bell, bellDays: days, bellNone: bell && !days.length, bellAny: days.length > 0, bellN: fresh > 9 ? '9+' : String(fresh), bellDot: fresh > 0 && !bell, bellFlip: () => { if (bell) { at({ pop: null }); return; } at({ pop: 'bell', _seen: feed.seen, toast: '' }); if (hub.feed) hub.feed('seen'); }, bellClear: () => hub.feed && hub.feed('clear'), goHist: () => at({ dev: 'hist', pop: null }), goStat: () => at({ dev: 'stat', pop: null }), goNote: () => at({ dev: 'set', xs: 'note', xtab: 'tray', pop: null }) });
    out.moreNotes = [tog('Предупреждать за день', 'Сообщение, когда заряда осталось примерно на день.', 'dayWarn', 1), tog('Подсказки на экране', 'Коротко показывать DPI, профиль и подключение наушников.', 'osd', 1)];
    // ---- история заряда
    out.on_hist = dev === 'hist';
    if (dev === 'hist') {
      const fore = s.fore || {}, ks = Object.keys(NAME).filter((k) => k !== 'rp' && ((s.link[k] || {}).found || fore[k])), k = ks.includes(s._hk) ? s._hk : ks.find(on) || ks[0], h = s._hs && s._hs.k === k ? s._hs : { list: [] }, wk = !s._hm, n = wk ? 7 : 30, now = Date.now(), from = start(now - (n - 1) * DAY), end = start(today + DAY * 2.5), X = (t) => 44 + (t - from) / (end - from) * 838, Y = (p) => 22 + (100 - p) * 1.9;
      const tag = k + (fore[k] ? JSON.stringify(fore[k]) : '') + ((s.link[k] || {}).bat ?? ''); if (k && tag !== histFor) { histFor = tag; setTimeout(() => loadHist(k), 0); }
      let l = h.list || [], i = l.findIndex((x) => x[0] >= from); l = i < 0 ? l.slice(-1) : l.slice(Math.max(0, i - 1)); const pts = l.map((x) => [Math.max(44, X(x[0])), Y(x[1])]), last = l[l.length - 1], f = h.fore || {}; if (last && now - last[0] > 0) pts.push([X(now), Y(last[1])]);
      const path = pts.map((q, j) => (j ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(''), x1 = pts.length ? pts[pts.length - 1] : null, slope = f.day && last && !last[2] ? f.day : 0; let dash = ''; if (slope && x1) { const dt = Math.min((end - now) / DAY, last[1] / slope); dash = `M${x1[0]} ${x1[1]}L${X(now + dt * DAY).toFixed(1)} ${Y(last[1] - slope * dt).toFixed(1)}`; }
      const marks = []; for (let j = 1; j < l.length; j++) if (l[j][2] && !l[j - 1][2] && l[j][0] >= from) marks.push({ x: X(l[j][0]).toFixed(1), t: '⚡' });
      const ticks = []; for (let j = 0; j < n; j++) if (wk || j % 5 === 4 || j === 0) { const t = from + j * DAY + DAY / 2; ticks.push({ x: X(t).toFixed(1), t: start(t) === today ? tr('Сегодня') : wk ? wd(t) + ' ' + new Date(t).getDate() : date(t) }); }
      Object.assign(out, { hDevs: ks.map((q) => ({ name: NAME[q], img: App.pic(s, q), p: v.tb[q].p, sub: (fore[q] && (s.link[q] || {}).chg ? tr('заряжается') : fore[q] && App.left(fore[q].hours, lang)) || tr('коплю данные'), on: q === k, pick: () => at({ _hk: q }) })), hNone: !ks.length, hAny: !!k, hName: k ? tr('Заряд') + ': ' + NAME[k] : '', hLine: path, hArea: x1 ? `${path}L${x1[0].toFixed(1)} ${Y(0)}L${pts[0][0].toFixed(1)} ${Y(0)}Z` : '', hDash: dash, hDots: x1 ? [{ x: x1[0], y: x1[1] }] : [], hGrid: [0, 25, 50, 75, 100].map((p) => ({ y: Y(p), ty: Y(p) + 4, d: `M44 ${Y(p)}H882`, t: p + '%' })), hThr: `M44 ${Y(s.thr)}H882`, hThrY: Y(s.thr) - 6, hThrT: tr('предупреждение') + ' ' + s.thr + '%', hTicks: ticks, hMarks: marks,
        hBig: [[tr('Прогноз'), last && last[2] ? tr('заряжается') : App.left(f.hours, lang) || tr('коплю данные')], [tr('Расход за день'), f.day ? '≈ ' + Math.round(f.day) + '%' : '—'], [tr('Последняя зарядка'), f.charged ? date(f.charged) + ', ' + hhmm(f.charged) : '—']].map(([a, b]) => ({ a, b })), hEmpty: !l.length, hSpan: ['Неделя', 'Месяц'].map((t, j) => ({ name: tr(t), on: wk === !j, pick: () => at({ _hm: j }) })), hWarn: [out.moreNotes[0]] });
    } else histFor = '';
    // ---- статистика
    out.on_stat = dev === 'stat';
    if (dev === 'stat') {
      if (Date.now() - statAt > 5000) { statAt = Date.now(); setTimeout(loadStat, 0); }
      const all = s._st || {}, ids = [...new Set(Object.values(all).flatMap((d) => Object.keys(d)))], k = ids.includes(s._sk) ? s._sk : '', nm = (q) => NAME[q] || tr('Другие мыши'), wk = !s._sm, n = wk ? 7 : 30, zero = { b: [0, 0, 0, 0], w: 0, ms: 0 };
      const get = (t, q) => { const d = all[key(t)] || {}; return (q ? [d[q] || zero] : Object.values(d)).reduce((a, x) => ({ b: a.b.map((y, j) => y + (x.b[j] || 0)), w: a.w + (x.w || 0), ms: a.ms + (x.ms || 0) }), zero); }, sum = (x) => x.b.reduce((a, b) => a + b, 0);
      const list = Array.from({ length: n }, (_, j) => start(today - (n - 1 - j) * DAY + DAY / 2)), vals = list.map((t) => sum(get(t, k))), top = Math.max(1, ...vals), step = 836 / n, wide = Math.min(64, step * 0.62), now = get(today, k), was = get(today - DAY / 2, k), week = list.slice(-7).reduce((a, t) => a + get(t, k).w, 0);
      const way = (m) => (m >= 1000 ? (m / 1000).toFixed(1).replace('.', lang === 'en' ? '.' : ',') + ' ' + tr('км') : Math.round(m) + ' ' + tr('м')), hrs = (ms) => { const q = Math.round(ms / 6e4); return q < 60 ? q + ' ' + tr('мин') : Math.floor(q / 60) + ' ' + tr('ч') + ' ' + (q % 60) + ' ' + tr('мин'); }, whole = Math.max(1, sum(now));
      const canWay = k ? !['rp', 'other'].includes(k) : true;
      Object.assign(out, { sOn: !!s.stat, sOff: !s.stat, sTog: [tog('Считать щелчки и путь', 'Хранится только на этом компьютере. Клавиши не считаются.', 'stat')], sMice: ['', ...ids].map((q) => ({ name: q ? nm(q) : tr('Все мыши'), img: App.pic(s, NAME[q] ? q : 'ms'), sub: num(sum(get(today, q)), lang) + ' ' + tr('щелчков сегодня'), on: q === k, pick: () => at({ _sk: q }) })),
        sBig: [[tr('Щелчков сегодня'), num(sum(now), lang), tr('вчера') + ' ' + num(sum(was), lang)], [tr('Путь мыши'), canWay ? way(now.w) : '—', canWay ? tr('за неделю') + ' ' + way(week) : tr('эта мышь не сообщает DPI')], [tr('Мышь в руке'), hrs(now.ms), tr('вчера') + ' ' + hrs(was.ms)]].map(([a, b, d]) => ({ a, b, d })),
        sBars: vals.map((q, j) => { const h = Math.max(q ? 3 : 0, q / top * 176), x = 40 + step * j + (step - wide) / 2, r = Math.min(6, h, wide / 2), y = 214 - h; return { d: h ? `M${x.toFixed(1)} 214V${(y + r).toFixed(1)}q0 ${-r} ${r} ${-r}h${(wide - 2 * r).toFixed(1)}q${r} 0 ${r} ${r}V214Z` : 'M0 0', o: list[j] === today ? '1' : '.5', x: (x + wide / 2).toFixed(1), y: (y - 7).toFixed(1), t: q && (wk || q === top) ? num(q, lang) : '', day: wk ? (list[j] === today ? tr('Сегодня') : wd(list[j]) + ' ' + new Date(list[j]).getDate()) : j % 5 === 4 ? date(list[j]) : '' }; }),
        sSpan: ['Неделя', 'Месяц'].map((t, j) => ({ name: tr(t), on: wk === !j, pick: () => at({ _sm: j }) })), sBtns: ['Левая', 'Правая', 'Колёсико', 'Боковые'].map((t, j) => ({ name: tr(t), v: num(now.b[j], lang), w: Math.round(now.b[j] / whole * 100) + '%' })), sClear: () => { if (!s._sc) { at({ _sc: true }); setTimeout(() => at({ _sc: false }), 4000); return; } at({ _sc: false }); if (hub.statsClear) hub.statsClear().then((x) => at({ _st: x || {} })); }, sClearT: tr(s._sc ? 'Нажмите ещё раз, чтобы очистить' : 'Очистить статистику') });
    }
    // ---- проверка кнопок
    listen(isDev && v.is_chk ? dev : '');
    if (T.on) {
      const DEB = { ms: s.deb, a9: s.a9.deb, s3: s.s3.deb }[dev], LIST = dev === 'a9' ? [0, 1, 2, 4, 8, 15, 20] : [4, 8, 12, 16, 20, 30], next = DEB === undefined ? null : LIST.find((x) => x > DEB), side = (n) => (T.n[n] ? T.n[n] + ' ' + tr('нажатий') : tr('ещё не нажата'));
      const rows = [[0, 'Левая кнопка'], [2, 'Правая кнопка'], [1, 'Колёсико: нажатие'], [4, 'Боковая верхняя'], [3, 'Боковая нижняя']], bad = rows.filter(([b]) => T.dbl[b] >= 2);
      const list = rows.map(([b, n]) => ({ name: tr(n), i: T.dbl[b] >= 2 ? '!' : T.n[b] ? '✓' : '•', cls: (T.dbl[b] >= 2 ? 'bad' : T.n[b] ? 'yes' : '') + (T.down[b] ? ' now' : ''), sub: T.down[b] ? tr('нажата сейчас') : T.dbl[b] ? tr('двойных щелчков') + ': ' + T.dbl[b] + ' / ' + T.n[b] : side(b) })), w = T.wheel;
      list.splice(3, 0, { name: tr('Колёсико: прокрутка'), i: w[0] && w[1] ? '✓' : '•', cls: w[0] && w[1] ? 'yes' : '', sub: w[0] || w[1] ? [w[0] ? tr('вверх') : '', w[1] ? tr('вниз') : ''].filter(Boolean).join(', ') : tr('ещё не проверено') });
      const idle = Date.now() - T.drawn > 1200 || !T.hz;
      Object.assign(out, { kRows: list, kBad: bad.length > 0, kBadT: bad.length ? tr(rows.find((r) => r[0] === bad[0][0])[1]) + ': ' + tr('щёлкает дважды') : '', kFix: next !== null && next !== undefined, kNoFix: next === null || next === undefined, kFixT: tr('Поставить') + ' ' + next + ' ' + tr('мс'), kFixGo: () => { at(dev === 'ms' ? { deb: next } : { [dev]: { ...s[dev], deb: next } }); reset(); }, kReset: reset, kHz: T.top ? (idle ? '' : '') + Math.round(T.hz) + ' ' + tr('Гц') : '—', kTop: T.top ? tr('наибольшая') + ': ' + Math.round(T.top) + ' ' + tr('Гц') : tr('Поводите мышью кругами') });
    }
    // ---- правка макроса
    if (v.is_mac && isDev) {
      const saved = s.macs[s.mac] || [], l = s._md || saved, put = (x, sel) => at({ _md: x, ...(sel === undefined ? {} : { _ms: sel }) }), dirty = !!s._md && JSON.stringify(s._md) !== JSON.stringify(saved), move = (a, b) => { if (a === b || a < 0 || b < 0 || b >= l.length) return; const x = l.slice(), [q] = x.splice(a, 1); x.splice(b, 0, q); put(x, b); };
      Object.assign(out, { mSteps: l.map((e, j) => ({ i: e[1] ? '↑' : '↓', cls: (e[1] ? 'up' : 'dn') + (s._ms === j ? ' sel' : ''), name: tr(UN[e[0]] || '?') + ', ' + tr(e[1] ? 'отпустить' : 'нажать'), ms: String(e[2]), set: (ev) => put(l.map((q, n) => (n === j ? [q[0], q[1], Math.max(0, Math.min(1200, Math.round(Number(ev.target.value)) || 0))] : q)), j), del: () => put(l.filter((_, n) => n !== j), null), pick: () => at({ _ms: j }), from: (ev) => { drag = j; ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', String(j)); }, over: (ev) => { if (drag >= 0) ev.preventDefault(); }, drop: (ev) => { ev.preventDefault(); const a = drag; drag = -1; move(a, j); }, keys: (ev) => { if (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') { ev.preventDefault(); move(j, j + (ev.key === 'ArrowUp' ? -1 : 1)); } } })),
        mTitle: tr('Макрос') + ' ' + (s.mac + 1), mNone: !l.length, mTotal: tr('всего') + ' ' + (l.reduce((a, e) => a + e[2], 0) / 1000).toFixed(2).replace('.', lang === 'en' ? '.' : ',') + ' ' + tr('с'), mDirty: dirty, mAdd: addKey, mAddT: tr(s._ma ? 'Нажмите клавишу…' : '+ Клавиша'), mPause: () => { if (!l.length) return; const j = Number.isInteger(s._ms) && s._ms < l.length ? s._ms : l.length - 1; put(l.map((q, n) => (n === j ? [q[0], q[1], Math.min(1200, q[2] + 200)] : q)), j); },
        mSave: () => { const x = whole(l), i = s.mac; at({ macs: s.macs.map((m, j) => (j === i ? x : m)), _md: null, _ms: null }); c.say(tr('Макрос') + ' ' + (i + 1) + ': ' + tr('сохранён'), 'ok'); }, mUndo: () => at({ _md: null, _ms: null }), mTry: () => { const t = document.getElementById('mactry'); if (!t || !l.length) return; t.value = ''; t.focus(); if (hub.playMacro) hub.playMacro(whole(l)).then((ok) => { if (!ok) c.say(tr('Сейчас проиграть макрос не получилось.'), 'info'); }); } });
    } else if (s._md || s._ma) { if (adding) adding(); setTimeout(() => at({ _md: null, _ms: null }), 0); }
    // ---- обновления
    if (dev === 'set' && s.xs === 'about') {
      if (!oldAsked && hub.upOld) { oldAsked = true; hub.upOld().then((x) => at({ _old: x || '' })); }
      Object.assign(out, { upModes: [['Устанавливать самой', 'Скачает и поставит, когда окно закрыто и вы не за компьютером.'], ['Скачивать и спрашивать', 'Останется нажать «Установить».'], ['Только сообщать', 'Скачивание и установка по кнопке.']].map(([n, t], j) => ({ name: tr(n), sub: tr(t), on: s.upMode === j, pick: () => at({ upMode: j }) })), upSelf: s.upMode === 0, upGame: [tog('Не обновлять во время игры', 'Ждёт, пока закроется полноэкранное окно.', 'noGame', 1)], upHand: s.upEvery === 4 && s.upMode < 2, upOldOn: !!s._old, upOldT: tr(s._ob ? 'Нажмите ещё раз, чтобы вернуть' : 'Вернуть прежнюю версию') + ' ' + (s._old || ''), upOldGo: () => { if (!s._ob) { at({ _ob: true }); setTimeout(() => at({ _ob: false }), 4000); return; } hub.upBack().then((ok) => { if (!ok) c.say(tr('Не получилось заменить файлы. Прежняя версия возвращена.'), 'err'); }); } });
    }
    // ---- моего устройства нет в списке
    const p = s._pb; out.pbOn = !!p; out.pbOpen = () => { at({ pop: null, _pb: { step: 0, list: [], sel: '', left: 30, seen: {} } }); const look = () => { if (c.state._pb && c.state._pb.step === 0 && hub.probeList) hub.probeList().then((l) => { const q = c.state._pb; if (q && q.step === 0) at({ _pb: { ...q, list: l, sel: l.some((x) => x.key === q.sel) ? q.sel : (l[0] || {}).key || '' } }); }); }; look(); clearInterval(clock); clock = setInterval(() => { if (c.state._pb && c.state._pb.step === 0) look(); else if (!c.state._pb) clearInterval(clock); }, 2000); };
    if (p) {
      const L = { rf: 'приёмник 2,4 ГГц', usb: 'кабель или приёмник', bt: 'Bluetooth' }, sel = p.list.find((x) => x.key === p.sel) || {}, q = p.seen || {}, mouse = sel.kind !== 'kbd', st = (ok, t, a, b) => ({ i: ok ? '✓' : '•', cls: ok ? 'yes' : '', name: tr(t), sub: tr(ok ? a : b) }), r = p.res || {};
      Object.assign(out, { pb0: p.step === 0, pb1: p.step === 1, pb2: p.step === 2, pbShut: () => { probeStop(); at({ _pb: null }); }, pbList: p.list.map((x) => ({ name: x.name, sub: tr(L[x.link]) + ' • ' + x.key, on: x.key === p.sel, pick: () => at({ _pb: { ...p, sel: x.key } }) })), pbNone: !p.list.length, pbCan: !!p.sel, pbGo: probeGo, pbStop: probeStop, pbName: tr('Проверяю') + ': ' + (sel.name || ''), pbLeft: p.left + ' ' + tr('с'), pbArc: `${Math.round(302 * p.left / 30)} 302`,
        pbTell: tr(!mouse ? 'Нажмите мультимедийные клавиши и сочетания с Fn' : !q.move ? 'Подвигайте мышь' : !q.click ? 'Нажмите кнопки и покрутите колёсико' : !q.side ? 'Нажмите боковые кнопки' : 'Нажмите кнопку DPI несколько раз'), pbTell2: tr(mouse ? 'Не выключайте мышь.' : 'Обычный текст набирать не нужно.'),
        pbSeen: mouse ? [st(true, 'Название и код', 'прочитано'), st(q.move, 'Движение', 'получено', 'жду'), st(q.click, 'Кнопки и колёсико', 'получены', 'жду'), st(q.side, 'Боковые кнопки', 'получены', 'жду'), st(q.dpi, 'Служебные сообщения', 'есть', 'жду')] : [st(true, 'Название и код', 'прочитано'), st((s.heard || 0) > 0, 'Служебные сообщения', 'есть', 'жду')],
        pbRes: p.step === 2 ? [['Название', r.name], ['Код', r.code], ['Подключение', tr(L[r.link] || '')], ['Заряд', r.battery === null ? tr('пока неизвестно') : r.battery + '%'], ['Служебный канал', tr(r.service ? 'есть' : 'не найден')], ['Сообщений получено', String(r.heard)]].map(([a, b]) => ({ a: tr(a), b })) : [], pbLook: () => hub.probeSave(q, true), pbSave: () => hub.probeSave(q, false).then((f) => { if (f) { at({ _pb: null }); c.say(tr('Файл сохранён') + ': ' + f.replace(/^.*[\\/]/, ''), 'ok'); } }) });
    }
    return out;
  };
};
