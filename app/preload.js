const { contextBridge, ipcRenderer: r } = require('electron');
const on = (ch, cb) => { r.on(ch, (_e, data) => cb(data)); };
contextBridge.exposeInMainWorld('hub', {
  ready: () => r.send('ready'),
  evActive: () => r.invoke('evActive'),
  load: () => r.invoke('load'),
  save: (state, tray) => r.send('save', state, tray),
  win: (what) => r.send('win', what),
  notify: (title, text) => r.send('notify', title, text),
  copySave: (data) => r.invoke('copySave', data),
  copyRead: (name) => r.invoke('copyRead', name),
  copyPick: () => r.invoke('copyPick'),
  upCheck: (online) => r.invoke('upCheck', !!online),
  winGet: () => r.invoke('winGet'),
  winSet: (k, v) => r.invoke('winSet', k, v),
  pickApp: () => r.invoke('pickApp'),
  upInstall: () => r.invoke('upInstall'),
  copyDir: () => r.send('copyDir'),
  write: (id, group, data) => r.invoke('write', id, group, data),
  fresh: (id) => r.send('fresh', id),
  onDevice: (cb) => { r.on('device', (_e, id, x) => cb(id, x)); },
  onState: (cb) => on('state', cb)
});
