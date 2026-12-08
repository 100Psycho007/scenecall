const { app, BrowserWindow, session, ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 800,
    minHeight: 600,
    backgroundColor: '#111b21',
    title: 'SceneCall — Production Messenger & Calling',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: false // Permit local media capture and dev testing
    }
  });

  // Explicitly grant media permissions (Camera, Microphone, Screen capture, Notifications)
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    const allowed = ['media', 'mediaKeySystem', 'notifications', 'camera', 'microphone'];
    if (allowed.includes(permission)) {
      callback(true);
    } else {
      callback(false);
    }
  });

  // Auto-save any browser downloads cleanly into Downloads\SceneCall
  session.defaultSession.on('will-download', (_event, item) => {
    const downloadsDir = path.join(app.getPath('downloads'), 'SceneCall');
    fs.mkdirSync(downloadsDir, { recursive: true });
    const safeName = item.getFilename().replace(/[^a-zA-Z0-9._-]/g, '_');
    item.setSavePath(path.join(downloadsDir, safeName));
  });

  // Load production dist or local dev server
  const isDev = process.env.NODE_ENV === 'development';
  if (isDev) {
    mainWindow.loadURL('http://localhost:3000');
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// IPC: Save recorded Blob directly to Downloads\SceneCall
ipcMain.handle('save-recording', async (_event, { filename, buffer }) => {
  try {
    const downloadsDir = path.join(app.getPath('downloads'), 'SceneCall');
    fs.mkdirSync(downloadsDir, { recursive: true });
    const safeName = String(filename || `scenecall-${Date.now()}.webm`).replace(/[^a-zA-Z0-9._-]/g, '_');
    const fullPath = path.join(downloadsDir, safeName);
    fs.writeFileSync(fullPath, Buffer.from(buffer));
    return { ok: true, path: fullPath, filename: safeName };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
});

ipcMain.handle('open-downloads-folder', async () => {
  const downloadsDir = path.join(app.getPath('downloads'), 'SceneCall');
  fs.mkdirSync(downloadsDir, { recursive: true });
  await shell.openPath(downloadsDir);
  return { ok: true };
});

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
