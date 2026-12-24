const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('cubicraft', {
  onMenu: (channel, callback) => {
    const allowed = ['menu:new', 'menu:settings', 'menu:room', 'menu:cabinet', 'menu:countertop', 'menu:basic-board', 'menu:basic-shape', 'menu:external-object', 'menu:plinth', 'menu:fit-object', 'menu:open', 'menu:save', 'menu:save-as', 'menu:unbanded', 'menu:walls-xray', 'menu:cut-list'];
    if (allowed.includes(channel)) ipcRenderer.on(channel, (_event, value) => callback(value));
  },
  openProject: () => ipcRenderer.invoke('project:open'),
  finishOpenProject: opened => ipcRenderer.invoke('project:finish-open', opened),
  openExternalObject: () => ipcRenderer.invoke('object:open'),
  saveProject: (objects, saveAs, unit) => ipcRenderer.invoke('project:save', objects, saveAs, unit),
  exportCutList: (rows, unit) => ipcRenderer.invoke('export:cut-list', rows, unit),
  listMaterials: () => ipcRenderer.invoke('materials:list'),
  saveMaterial: record => ipcRenderer.invoke('materials:save', record),
  materialCatalogImage: id => ipcRenderer.invoke('materials:catalog-image', id),
  resetProjectPath: () => ipcRenderer.invoke('project:reset-path'),
  confirmDiscard: () => ipcRenderer.invoke('project:confirm-discard')
});
