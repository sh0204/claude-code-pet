const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('pet', {
  onUpdate: f => ipcRenderer.on('update', (_, d) => f(d)),
  onSide: f => ipcRenderer.on('side', (_, d) => f(d)),
  hover: on => ipcRenderer.send('hover', !!on),
  drag: on => ipcRenderer.send('drag', !!on),
  open: id => ipcRenderer.send('open', id),
  dismiss: id => ipcRenderer.send('dismiss', id),
  menu: () => ipcRenderer.send('menu'),
  answer: (id, value) => ipcRenderer.send('answer', id, value)
});
