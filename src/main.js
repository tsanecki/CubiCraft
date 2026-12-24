const { app, BrowserWindow, dialog, ipcMain, Menu } = require('electron');
const { createReadStream } = require('node:fs');
const { lstat } = require('node:fs/promises');
const path = require('node:path');
const { readProject, writeProject } = require('./project-file');

let mainWindow;
let projectSession;
const projectFilters = [{ name: 'Projekt CubiCraft', extensions: ['cubi'] }];

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1000,
    minHeight: 650,
    backgroundColor: '#111827',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  projectSession = {};
  mainWindow.webContents.on('did-start-navigation', (event) => {
    if (event.isMainFrame && !event.isSameDocument) projectSession = {};
  });
  mainWindow.webContents.on('did-finish-load', () => {
    const menu = Menu.getApplicationMenu();
    for (const [id, channel] of [['show-unbanded', 'menu:unbanded'], ['walls-xray', 'menu:walls-xray']]) {
      const item = menu?.getMenuItemById(id);
      if (item) mainWindow.webContents.send(channel, item.checked);
    }
  });
  mainWindow.loadFile(path.join(__dirname, 'index.html'));
}

function sendToRenderer(channel) {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(channel);
}

function handleProjectCommand(channel, handler) {
  ipcMain.handle(channel, (event, ...args) => {
    if (!mainWindow || mainWindow.isDestroyed() || event.sender !== mainWindow.webContents
      || event.senderFrame !== mainWindow.webContents.mainFrame) return null;
    return handler(mainWindow, projectSession, ...args);
  });
}

// The material library is shared between projects, but local to this installation.
const materialStore = require('./material-library-store.cjs');
const materialRoot = () => path.join(app.getPath('userData'), 'material-library');
handleProjectCommand('materials:list', () => materialStore.listMaterials(materialRoot()));
handleProjectCommand('materials:save', (_window, _session, record) => materialStore.saveMaterial(materialRoot(), record));
handleProjectCommand('materials:catalog-image', (_window, _session, id) => materialStore.catalogImage(materialRoot(), id));

async function showFileError(window, message, error) {
  if (window.isDestroyed()) return;
  await dialog.showMessageBox(window, { type: 'error', message, detail: error.message });
}

handleProjectCommand('object:open', async window => {
  try {
    const result = await dialog.showOpenDialog(window, {
      title: 'Wybierz model 3D',
      properties: ['openFile'],
      filters: [{ name: 'Modele 3D (DAE, OBJ)', extensions: ['dae', 'obj'] }]
    });
    if (result.canceled || window.isDestroyed()) return null;
    const [file] = result.filePaths;
    const extension = path.extname(file);
    const format = extension.slice(1).toLowerCase();
    if (format !== 'obj' && format !== 'dae') throw new Error('Wybierz plik DAE lub OBJ.');
    const limit = 32 * 1024 * 1024;
    const chunks = [];
    for await (const chunk of createReadStream(file, { end: limit })) chunks.push(chunk);
    const bytes = Buffer.concat(chunks);
    if (bytes.length > limit) throw new Error('Plik modelu przekracza limit 32 MiB.');
    const utf16 = bytes[0] === 255 && bytes[1] === 254 ? 'utf-16le'
      : bytes[0] === 254 && bytes[1] === 255 ? 'utf-16be' : null;
    const text = new TextDecoder(utf16 ?? 'utf-8', { fatal: true }).decode(bytes);
    return { name: path.basename(file, extension), format, text };
  } catch (error) {
    await showFileError(window, 'Nie udało się odczytać modelu.', error);
    return null;
  }
});

async function chooseSavePath(window, previousPath) {
  const result = await dialog.showSaveDialog(window, {
    title: 'Zapisz projekt',
    defaultPath: previousPath ?? 'Projekt.cubi',
    filters: projectFilters
  });
  if (result.canceled) return null;
  if (path.extname(result.filePath).toLowerCase() === '.cubi') return result.filePath;

  const filePath = result.filePath + '.cubi';
  try {
    await lstat(filePath);
  } catch (error) {
    if (error.code === 'ENOENT') return filePath;
    throw error;
  }
  const { response } = await dialog.showMessageBox(window, {
    type: 'warning',
    message: `Zastąpić plik „${path.basename(filePath)}”?`,
    buttons: ['Anuluj', 'Zastąp'],
    defaultId: 0,
    cancelId: 0
  });
  return response === 1 ? filePath : null;
}

handleProjectCommand('project:open', async (window, session) => {
  delete session.pendingPath;
  try {
    const result = await dialog.showOpenDialog(window, {
      title: 'Otwórz projekt',
      defaultPath: session.filePath,
      properties: ['openFile'],
      filters: projectFilters
    });
    if (result.canceled) return null;
    const [filePath] = result.filePaths;
    const objects = await readProject(filePath);
    if (window.isDestroyed()) return null;
    session.pendingPath = filePath;
    return { name: path.basename(filePath), objects };
  } catch (error) {
    await showFileError(window, 'Nie udało się otworzyć projektu.', error);
    return null;
  }
});

handleProjectCommand('project:finish-open', (_window, session, opened) => {
  if (opened === true && session.pendingPath) session.filePath = session.pendingPath;
  delete session.pendingPath;
});

handleProjectCommand('project:save', async (window, session, objects, saveAs, unit) => {
  try {
    const filePath = !session.filePath || saveAs
      ? await chooseSavePath(window, session.filePath)
      : session.filePath;
    if (!filePath || window.isDestroyed()) return null;
    await writeProject(filePath, objects, unit);
    if (window.isDestroyed()) return null;
    session.filePath = filePath;
    return path.basename(filePath);
  } catch (error) {
    await showFileError(window, 'Nie udało się zapisać projektu.', error);
    return null;
  }
});

handleProjectCommand('project:reset-path', (_window, session) => { delete session.filePath; });

handleProjectCommand('project:confirm-discard', async (window) => {
  const { response } = await dialog.showMessageBox(window, {
    type: 'warning',
    message: 'Projekt zawiera niezapisane zmiany.',
    detail: 'Czy chcesz kontynuować bez zapisywania?',
    buttons: ['Anuluj', 'Odrzuć zmiany'],
    defaultId: 0,
    cancelId: 0
  });
  return response === 1;
});

handleProjectCommand('export:cut-list', async (window, _session, rows, unit) => {
  try {
    const { validateRows, writeCutList } = require('./cut-list-ods.cjs');
    validateRows(rows);
    if (!rows.length) {
      await dialog.showMessageBox(window, { type: 'info', message: 'Brak płyt do wyeksportowania.' });
      return false;
    }
    const result = await dialog.showSaveDialog(window, {
      title: 'Eksport rozkroju płyt', defaultPath: 'Rozkrój płyt.ods',
      filters: [{ name: 'Arkusz OpenDocument (LibreOffice Calc)', extensions: ['ods'] }]
    });
    if (result.canceled || window.isDestroyed()) return false;
    let target = result.filePath;
    if (path.extname(target).toLowerCase() !== '.ods') {
      target += '.ods';
      let exists = false;
      try { await lstat(target); exists = true; }
      catch (error) { if (error.code !== 'ENOENT') throw error; }
      if (exists) {
        const { response } = await dialog.showMessageBox(window, { type: 'warning',
          message: `Zastąpić plik „${path.basename(target)}”?`, buttons: ['Anuluj', 'Zastąp'], defaultId: 0, cancelId: 0 });
        if (response !== 1) return false;
      }
    }
    await writeCutList(target, rows, unit);
    return true;
  } catch (error) {
    await showFileError(window, 'Nie udało się wyeksportować rozkroju płyt.', error);
    return false;
  }
});

function buildMenu() {
  const template = [
    {
      label: 'Plik',
      submenu: [
        { label: 'Nowy', accelerator: 'CmdOrCtrl+N', click: () => sendToRenderer('menu:new') },
        { label: 'Otwórz…', accelerator: 'CmdOrCtrl+O', click: () => sendToRenderer('menu:open') },
        { type: 'separator' },
        { label: 'Zapisz', accelerator: 'CmdOrCtrl+S', click: () => sendToRenderer('menu:save') },
        { label: 'Zapisz jako…', accelerator: 'CmdOrCtrl+Shift+S', click: () => sendToRenderer('menu:save-as') },
        { type: 'separator' },
        { label: 'Eksport', submenu: [
          { label: 'Rozkrój płyt', click: () => sendToRenderer('menu:cut-list') }
        ] },
        { type: 'separator' },
        { label: 'Ustawienia…', click: () => sendToRenderer('menu:settings') },
        { type: 'separator' },
        { label: 'Zakończ', role: 'quit' }
      ]
    },
    {
      label: 'Wstaw',
      submenu: [
        { label: 'Pomieszczenie', accelerator: 'CmdOrCtrl+Shift+R', click: () => sendToRenderer('menu:room') },
        { label: 'Szafka…', accelerator: 'CmdOrCtrl+Shift+B', click: () => sendToRenderer('menu:cabinet') },
        { label: 'Blat…', click: () => sendToRenderer('menu:countertop') },
        { label: 'Płyta podstawowa…', click: () => sendToRenderer('menu:basic-board') },
        { label: 'Kształt podstawowy…', click: () => sendToRenderer('menu:basic-shape') },
        { label: 'Obiekt…', click: () => sendToRenderer('menu:external-object') },
        { label: 'Cokół', click: () => sendToRenderer('menu:plinth') }
      ]
    },
    { label: 'Narzędzia', submenu: [
      { label: 'Wsadź obiekt', click: () => sendToRenderer('menu:fit-object') }
    ] },
    { label: 'Widok', submenu: [
      { label: 'Pokaż nieoklejone brzegi', type: 'checkbox', id: 'show-unbanded', checked: false,
        click: item => {
          if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('menu:unbanded', item.checked);
        } },
      { label: 'Ściany RTG', type: 'checkbox', id: 'walls-xray', checked: true,
        click: item => {
          if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('menu:walls-xray', item.checked);
        } },
      { type: 'separator' }, { role: 'reload' }, { role: 'toggledevtools' }
    ] }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.whenReady().then(() => {
  buildMenu();
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
