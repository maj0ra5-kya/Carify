// Carify per PC – processo principale Electron
const { app, BrowserWindow, Menu, dialog, ipcMain, net, protocol, shell } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const WEB_DIR = path.join(__dirname, 'web');
const ORIGIN = 'app://carify';
const STATE_KEY = 'carify/state/v2';

// Schema "app://" con le stesse capacità di https (localStorage, fetch...): i dati restano
// legati a un'origine fissa e sopravvivono ai riavvii e agli aggiornamenti.
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
]);

app.setAppUserModelId('com.carify.desktop');

// le prove automatiche (CARIFY_SCREENSHOT) usano una cartella dati a parte: non toccano mai i dati veri
if (process.env.CARIFY_SCREENSHOT) app.setPath('userData', path.join(os.tmpdir(), 'carify-test-profile')); // necessario per le notifiche di Windows

if (!app.requestSingleInstanceLock()) {
  app.quit();
}

let win = null;

function serveApp() {
  protocol.handle('app', (request) => {
    const { pathname } = new URL(request.url);
    let file = path.normalize(path.join(WEB_DIR, decodeURIComponent(pathname)));
    if (!file.startsWith(WEB_DIR)) return new Response('Not found', { status: 404 });
    // app a pagina singola: ogni percorso sconosciuto (es. /veicolo/123) carica index.html
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(WEB_DIR, 'index.html');
    return net.fetch(pathToFileURL(file).toString());
  });
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 480,
    minHeight: 600,
    title: 'Carify',
    backgroundColor: '#0B0A0A',
    // Il menu non è visibile (barra del titolo integrata) ma le sue scorciatoie restano attive.
    // barra del titolo integrata nell'app, con i pulsanti nativi di Windows (riduci, ingrandisci, chiudi)
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#0B0A0A', symbolColor: '#B2ACAD', height: 40 },
    icon: path.join(__dirname, 'build', 'icon.png'),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.once('ready-to-show', () => win.show());

  // link esterni (Mappe, email, telefono) nel browser / app predefinita
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^(https?|mailto|tel):/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(ORIGIN)) {
      e.preventDefault();
      if (/^(https?|mailto|tel):/.test(url)) shell.openExternal(url);
    }
  });

  win.loadURL(`${ORIGIN}/`);

  // verifica automatica: CARIFY_SCREENSHOT=percorso.png salva uno screenshot ed esce.
  // Opzionali: CARIFY_SEED=file.json (dati di prova), CARIFY_ROUTE=/percorso, CARIFY_SIZE=1400x900
  if (process.env.CARIFY_SCREENSHOT) {
    const env = process.env;
    if (env.CARIFY_SIZE) {
      const [w, h] = env.CARIFY_SIZE.split('x').map(Number);
      win.setContentSize(w, h);
    }
    win.webContents.on('console-message', (e) => e.level !== 'warning' && console.log('[web]', e.level, e.message));
    let seeded = !env.CARIFY_SEED;
    win.webContents.on('did-finish-load', async () => {
      if (!seeded) {
        seeded = true;
        const json = fs.readFileSync(env.CARIFY_SEED, 'utf8');
        await win.webContents.executeJavaScript(`localStorage.clear(); localStorage.setItem(${JSON.stringify(STATE_KEY)}, ${JSON.stringify(json)})`);
        win.loadURL(`${ORIGIN}${env.CARIFY_ROUTE || '/'}`);
        return;
      }
      setTimeout(async () => {
        const img = await win.webContents.capturePage();
        fs.writeFileSync(env.CARIFY_SCREENSHOT, img.toPNG());
        app.quit();
      }, 3500);
    });
  }
}

// ---------- PDF e stampa ----------

async function withHtmlWindow(html, fn) {
  const tmp = path.join(os.tmpdir(), `carify-${Date.now()}.html`);
  fs.writeFileSync(tmp, html, 'utf8');
  const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false } });
  try {
    await w.loadFile(tmp);
    return await fn(w);
  } finally {
    w.destroy();
    fs.rm(tmp, () => {});
  }
}

ipcMain.handle('carify:save-pdf', async (_e, html, fileName) => {
  const { canceled, filePath } = await dialog.showSaveDialog(win, {
    title: 'Salva report spese',
    defaultPath: path.join(app.getPath('documents'), fileName || 'Carify-report.pdf'),
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
  });
  if (canceled || !filePath) return null;
  const pdf = await withHtmlWindow(html, (w) => w.webContents.printToPDF({ pageSize: 'A4', printBackground: true }));
  fs.writeFileSync(filePath, pdf);
  shell.openPath(filePath);
  return filePath;
});

ipcMain.handle('carify:print', (_e, html) =>
  withHtmlWindow(
    html,
    (w) => new Promise((resolve) => w.webContents.print({ printBackground: true }, () => resolve())),
  ),
);

ipcMain.handle('carify:export-backup', () => exportBackup());
ipcMain.handle('carify:import-backup', () => importBackup());

function focusWindow() {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

ipcMain.on('carify:focus', focusWindow);

// ---------- Backup dei dati ----------

async function exportBackup() {
  const json = await win.webContents.executeJavaScript(`localStorage.getItem(${JSON.stringify(STATE_KEY)})`);
  if (!json) {
    dialog.showMessageBox(win, { type: 'info', message: 'Non ci sono ancora dati da esportare.' });
    return;
  }
  const { canceled, filePath } = await dialog.showSaveDialog(win, {
    title: 'Esporta backup Carify',
    defaultPath: path.join(app.getPath('documents'), `Carify-backup-${new Date().toISOString().slice(0, 10)}.json`),
    filters: [{ name: 'Backup Carify', extensions: ['json'] }],
  });
  if (canceled || !filePath) return;
  fs.writeFileSync(filePath, json, 'utf8');
  dialog.showMessageBox(win, { type: 'info', message: 'Backup salvato', detail: filePath });
}

async function importBackup() {
  const { canceled, filePaths } = await dialog.showOpenDialog(win, {
    title: 'Importa backup Carify',
    filters: [{ name: 'Backup Carify', extensions: ['json'] }],
    properties: ['openFile'],
  });
  if (canceled || !filePaths[0]) return;
  let json;
  try {
    json = fs.readFileSync(filePaths[0], 'utf8');
    const data = JSON.parse(json);
    if (!data || typeof data !== 'object' || !Array.isArray(data.vehicles)) throw new Error();
  } catch {
    dialog.showMessageBox(win, { type: 'error', message: 'Il file scelto non è un backup di Carify valido.' });
    return;
  }
  const { response } = await dialog.showMessageBox(win, {
    type: 'warning',
    buttons: ['Annulla', 'Sostituisci i dati'],
    defaultId: 0,
    cancelId: 0,
    message: 'Sostituire i dati attuali con quelli del backup?',
    detail: 'Veicoli, spese e scadenze presenti ora in Carify verranno sostituiti.',
  });
  if (response !== 1) return;
  await win.webContents.executeJavaScript(`localStorage.setItem(${JSON.stringify(STATE_KEY)}, ${JSON.stringify(json)})`);
  win.loadURL(`${ORIGIN}/`);
}

function buildMenu() {
  const template = [
    {
      label: 'File',
      submenu: [
        { label: 'Esporta backup…', accelerator: 'CmdOrCtrl+S', click: exportBackup },
        { label: 'Importa backup…', accelerator: 'CmdOrCtrl+O', click: importBackup },
        { type: 'separator' },
        { role: 'quit', label: 'Esci' },
      ],
    },
    {
      label: 'Modifica',
      submenu: [
        { role: 'undo', label: 'Annulla' },
        { role: 'redo', label: 'Ripeti' },
        { type: 'separator' },
        { role: 'cut', label: 'Taglia' },
        { role: 'copy', label: 'Copia' },
        { role: 'paste', label: 'Incolla' },
        { role: 'selectAll', label: 'Seleziona tutto' },
      ],
    },
    {
      label: 'Visualizza',
      submenu: [
        { role: 'reload', label: 'Ricarica' },
        { role: 'resetZoom', label: 'Dimensione reale' },
        { role: 'zoomIn', label: 'Ingrandisci' },
        { role: 'zoomOut', label: 'Riduci' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'Schermo intero' },
        ...(app.isPackaged ? [] : [{ role: 'toggleDevTools', label: 'Strumenti sviluppatore' }]),
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.on('second-instance', () => {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.focus();
});

app.whenReady().then(() => {
  if (!fs.existsSync(path.join(WEB_DIR, 'index.html'))) {
    dialog.showErrorBox('Carify', 'App web non trovata. Esegui prima "npm run web".');
    app.quit();
    return;
  }
  serveApp();
  buildMenu();
  createWindow();
});

app.on('window-all-closed', () => app.quit());
