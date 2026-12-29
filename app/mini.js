const { contextBridge, ipcRenderer: r } = require('electron');
contextBridge.exposeInMainWorld('mini', { ready: () => r.send('miniReady'), on: (cb) => { r.on('mini', (_e, x) => cb(x)); }, size: (h, w) => r.send('miniSize', h, w), act: (x) => r.send('miniDo', x) });
