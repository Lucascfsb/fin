const { app, BrowserWindow, shell } = require('electron');
const path = require('path');
const { startServer, stopServer } = require('../server/index');

const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;
const DEV_URL = 'http://127.0.0.1:5173';
const API_PORT = 3001;

let mainWindow = null;

function resolveDbPath() {
  if (app.isPackaged) {
    return path.join(app.getPath('userData'), 'financas.db');
  }
  return path.join(__dirname, '..', 'financas.db');
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 1024,
    minHeight: 680,
    backgroundColor: '#09090b',
    title: 'Finanças Desktop',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://127.0.0.1') || url.startsWith('file://')) {
      return { action: 'allow' };
    }
    shell.openExternal(url);
    return { action: 'deny' };
  });

  if (isDev && process.env.NODE_ENV === 'development') {
    mainWindow.loadURL(DEV_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  try {
    const dbPath = resolveDbPath();
    await startServer({ port: API_PORT, host: '127.0.0.1', dbPath });
    createWindow();
  } catch (err) {
    console.error('Erro ao iniciar o servidor local:', err);
    app.quit();
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', async () => {
  await stopServer();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', async () => {
  await stopServer();
});
