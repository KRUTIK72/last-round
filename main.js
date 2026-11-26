/* Last Round — оболочка Electron: окно игры + автообновление через GitHub Releases.
   Игра лежит в game/index.html и открывается по адресу app://local/index.html (свой протокол вместо file://:
   так работают ES-модули, стабильно хранятся сохранения, и нельзя выйти за папку игры). */
const { app, BrowserWindow, protocol, shell, dialog, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const { autoUpdater } = require('electron-updater');
const { resolveRequest } = require('./lib/serve');

const GAME_DIR = path.join(__dirname, 'game');
let win = null;

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }
]);

function registerGameProtocol() {
  protocol.handle('app', async (request) => {
    const hit = resolveRequest(GAME_DIR, new URL(request.url).pathname);
    if (!hit) return new Response('Not found', { status: 404 });
    try {
      const data = await fs.promises.readFile(hit.file);
      return new Response(data, { headers: { 'Content-Type': hit.mime, 'Cache-Control': 'no-store' } });
    } catch (e) { return new Response('Read error', { status: 500 }); }
  });
}

function createWindow() {
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    width: 1280, height: 720, minWidth: 960, minHeight: 540,
    backgroundColor: '#05070c', title: 'Last Round', autoHideMenuBar: true, show: false,
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, devTools: !app.isPackaged, backgroundThrottling: false }
  });
  win.once('ready-to-show', () => win.show());
  win.loadURL('app://local/index.html');
  // внешние ссылки — в обычном браузере, внутри игры никуда не уходим
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/i.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://')) e.preventDefault(); });
  // F11 — полный экран (меню убрано, поэтому горячую клавишу обрабатываем сами)
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
  });
  win.on('closed', () => { win = null; });
}

function setupUpdater() {
  if (!app.isPackaged) return;                 // при `npm start` обновления не проверяем
  autoUpdater.autoDownload = true;             // качаем тихо, в фоне
  autoUpdater.autoInstallOnAppQuit = true;     // если не перезапустили сейчас — поставится при выходе
  autoUpdater.on('update-downloaded', (info) => {
    dialog.showMessageBox(win, {
      type: 'info', buttons: ['Перезапустить сейчас', 'Позже'], defaultId: 0, cancelId: 1,
      title: 'Last Round', message: 'Вышла новая версия ' + info.version,
      detail: 'Обновление скачано. Перезапустить игру сейчас? Если выбрать «Позже» — оно установится при следующем выходе из игры.'
    }).then((r) => { if (r.response === 0) autoUpdater.quitAndInstall(); });
  });
  autoUpdater.on('error', (e) => console.error('[updater]', e && e.message ? e.message : e));
  const check = () => autoUpdater.checkForUpdates().catch(() => { });
  check();
  setInterval(check, 30 * 60 * 1000);          // и потом каждые полчаса, пока игра открыта
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    registerGameProtocol();
    createWindow();
    setupUpdater();
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  });
  app.on('window-all-closed', () => { app.quit(); });
}
