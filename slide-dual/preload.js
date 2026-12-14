const { contextBridge, ipcRenderer, webUtils } = require('electron');
const on = (ch) => (cb) => ipcRenderer.on(ch, (_e, v) => cb(v));
contextBridge.exposeInMainWorld('api', {
  openDialog: () => ipcRenderer.invoke('open-dialog'),
  loadPath: (p) => ipcRenderer.invoke('load-path', p),
  pathOf: (file) => webUtils.getPathForFile(file),
  getDeck: () => ipcRenderer.invoke('get-deck'),
  goto: (i) => ipcRenderer.send('goto', i),
  blank: (b) => ipcRenderer.send('blank', b),
  nav: (c) => ipcRenderer.send('nav', c),
  projToggle: () => ipcRenderer.send('proj-toggle'),
  projDisplay: (id) => ipcRenderer.send('proj-display', id),
  projQuery: () => ipcRenderer.send('proj-query'),
  onDeck: on('deck'), onSlide: on('slide'), onStatus: on('status'),
  onProj: on('proj-status'), onNav: on('nav'),
});
