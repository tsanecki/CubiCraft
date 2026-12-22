const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('cubicraft', {
  onMenu: (channel, callback) => {
    const allowed = ['menu:new', 'menu:room', 'menu:cabinet', 'menu:countertop', 'menu:open', 'menu:save', 'menu:save-as', 'menu:unbanded', 'menu:cut-list'];
    if (allowed.includes(channel)) ipcRenderer.on(channel, (_event, value) => callback(value));
  },
  openProject: () => ipcRenderer.invoke('project:open'),
  saveProject: (objects, saveAs) => ipcRenderer.invoke('project:save', objects, saveAs),
  exportCutList: rows => ipcRenderer.invoke('export:cut-list', rows),
  listMaterials: () => ipcRenderer.invoke('materials:list'),
  saveMaterial: record => ipcRenderer.invoke('materials:save', record),
  materialCatalogImage: id => ipcRenderer.invoke('materials:catalog-image', id),
  resetProjectPath: () => ipcRenderer.invoke('project:reset-path'),
  confirmDiscard: () => ipcRenderer.invoke('project:confirm-discard')
});
