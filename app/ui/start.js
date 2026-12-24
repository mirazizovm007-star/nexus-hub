(async () => {
  const box = document.getElementById('app'), t = document.createElement('template');
  t.innerHTML = window.NEX_TEMPLATE;
  let old = { attrs: {}, on: {}, kids: [] }, view = null, place = '';
  const fill = () => box.querySelectorAll('input[type=range]').forEach((r) => r.style.setProperty('--p', (r.value - r.min) / (r.max - r.min) * 100 + '%'));
  const draw = (raw, c) => {
    view = view || window.NexView(window.NexApp, c); const v = view(raw), next = { attrs: {}, on: {}, kids: [] };
    t.content.childNodes.forEach((n) => expand(n, v, next.kids));
    kids(box, old.kids, next.kids); old = next; fill();
    const now = c.state.dev + (raw.tabs.find((x) => x.on) || {}).name; if (now !== place) { place = now; const m = box.querySelector('main'); if (m) m.scrollTop = 0; }
    document.body.style.background = v.page; document.documentElement.style.colorScheme = v.v.bg === '#e9eef4' ? 'light' : 'dark'; document.documentElement.lang = { uz: 'uz', uzc: 'uz-Cyrl', en: 'en' }[c.state.lang] || 'ru';
  };
  const engine = await window.NexEngine(window.NexApp, window.hub, { draw, evActive: await window.hub.evActive() });
  window.nexApp = engine.c; window.hub.ready();
  const shut = () => { if (engine.c.state.pop) engine.c.setState({ pop: null }); };
  addEventListener('keydown', (e) => { if (e.key === 'Escape') shut(); }); addEventListener('blur', shut);
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', engine.c.changed);
})();
