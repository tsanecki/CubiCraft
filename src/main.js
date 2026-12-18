const { app, BrowserWindow, dialog, ipcMain, Menu } = require('electron');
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

async function showFileError(window, message, error) {
  if (window.isDestroyed()) return;
  await dialog.showMessageBox(window, { type: 'error', message, detail: error.message });
}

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
    session.filePath = filePath;
    return { name: path.basename(filePath), objects };
  } catch (error) {
    await showFileError(window, 'Nie udało się otworzyć projektu.', error);
    return null;
  }
});

handleProjectCommand('project:save', async (window, session, objects, saveAs) => {
  try {
    const filePath = !session.filePath || saveAs
      ? await chooseSavePath(window, session.filePath)
      : session.filePath;
    if (!filePath || window.isDestroyed()) return null;
    await writeProject(filePath, objects);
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
        { label: 'Zakończ', role: 'quit' }
      ]
    },
    {
      label: 'Wstaw',
      submenu: [
        { label: 'Pomieszczenie', accelerator: 'CmdOrCtrl+Shift+R', click: () => sendToRenderer('menu:room') },
        { label: 'Szafka…', accelerator: 'CmdOrCtrl+Shift+B', click: () => sendToRenderer('menu:cabinet') }
      ]
    },
    { label: 'Widok', submenu: [{ role: 'reload' }, { role: 'toggledevtools' }] }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.whenReady().then(() => {
  buildMenu();
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
