'use strict';

/**
 * WächterOS – Electron-Hauptprozess.
 *
 * Alles bleibt lokal auf diesem Rechner:
 * - Daten: <userData>/waechteros-data.json (unter Windows typischerweise
 *   %APPDATA%\WächterOS\waechteros-data.json)
 * - Backups: <userData>/backups/ (maximal 10, rotierend)
 * - Anhänge: <userData>/attachments/<Dokument-ID>/
 *
 * Kein Server, keine Cloud, keine Remote-Inhalte in der Oberfläche.
 * Externe Links sind nur zu https://github.com/ erlaubt und laufen
 * über den dafür vorgesehenen IPC-Kanal.
 */

const fs = require('node:fs');
const path = require('node:path');
const { app, BrowserWindow, dialog, ipcMain, Menu, shell } = require('electron');

const GITHUB_REPO = 'worell79/waechteros';
const MAX_BACKUPS = 10;

let mainWindow = null;

// ---------------------------------------------------------------------------
// Pfade
// ---------------------------------------------------------------------------

function userDataDir() {
  return app.getPath('userData');
}

function dataFilePath() {
  return path.join(userDataDir(), 'waechteros-data.json');
}

function backupsDir() {
  return path.join(userDataDir(), 'backups');
}

function attachmentsDir() {
  return path.join(userDataDir(), 'attachments');
}

function timestampForFilename(date = new Date()) {
  // ISO-Zeitstempel ohne Zeichen, die in Dateinamen stören.
  return date.toISOString().replace(/[:.]/g, '-');
}

// ---------------------------------------------------------------------------
// Daten laden / speichern
// ---------------------------------------------------------------------------

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Lädt den gespeicherten Zustand.
 * - Datei fehlt: null (die Oberfläche legt dann einen Leerzustand an)
 * - Datei korrupt: Sicherungskopie als .corrupt-<Zeitstempel> ablegen, null
 */
function loadState() {
  const file = dataFilePath();
  let raw;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch (err) {
    if (err && err.code === 'ENOENT') return null;
    throw err;
  }

  try {
    const parsed = JSON.parse(raw);
    if (!isPlainObject(parsed)) throw new Error('Gespeicherter Zustand ist kein Objekt.');
    return parsed;
  } catch {
    try {
      fs.copyFileSync(file, `${file}.corrupt-${timestampForFilename()}`);
    } catch {
      // Wenn selbst die Sicherungskopie scheitert, bleibt es beim Leerzustand;
      // die korrupte Datei wird nicht gelöscht.
    }
    return null;
  }
}

/** Legt vor dem Überschreiben ein rotierendes Backup an (max. 10). */
function rotateBackup() {
  const file = dataFilePath();
  if (!fs.existsSync(file)) return;

  const dir = backupsDir();
  fs.mkdirSync(dir, { recursive: true });
  const backupPath = path.join(dir, `waechteros-data-${timestampForFilename()}.json`);
  fs.copyFileSync(file, backupPath);

  const backups = fs
    .readdirSync(dir)
    .filter((name) => name.startsWith('waechteros-data-') && name.endsWith('.json'))
    .sort(); // Zeitstempel im Namen -> alphabetisch = chronologisch

  while (backups.length > MAX_BACKUPS) {
    const oldest = backups.shift();
    try {
      fs.unlinkSync(path.join(dir, oldest));
    } catch {
      // Einzelnes nicht löschbares Backup ist kein Abbruchgrund.
    }
  }
}

/**
 * Speichert den Zustand atomar: erst in eine temporäre Datei im selben
 * Ordner schreiben, dann per rename ersetzen. So bleibt bei einem Abbruch
 * mitten im Schreiben die alte Datei heil.
 */
function saveState(state) {
  if (!isPlainObject(state)) {
    throw new Error('Zu speichernder Zustand muss ein Objekt sein.');
  }

  const dir = userDataDir();
  fs.mkdirSync(dir, { recursive: true });
  rotateBackup();

  const file = dataFilePath();
  const tmpFile = path.join(
    dir,
    `.waechteros-data.json.tmp-${process.pid}-${Date.now()}`,
  );
  const content = `${JSON.stringify(state, null, 2)}\n`;

  try {
    const fd = fs.openSync(tmpFile, 'w');
    try {
      fs.writeFileSync(fd, content, 'utf8');
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(tmpFile, file);
  } catch (err) {
    try {
      fs.unlinkSync(tmpFile);
    } catch {
      // Temporärdatei war evtl. gar nicht angelegt.
    }
    throw err;
  }

  return { ok: true };
}

/** Liest nur die Vollbild-Einstellung für den Start; Fehler sind egal. */
function fullscreenStartWanted() {
  try {
    const raw = fs.readFileSync(dataFilePath(), 'utf8');
    const parsed = JSON.parse(raw);
    return Boolean(
      isPlainObject(parsed) &&
        isPlainObject(parsed.settings) &&
        parsed.settings.fullscreenStart === true,
    );
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Export / Import
// ---------------------------------------------------------------------------

async function exportState(state) {
  if (!isPlainObject(state)) {
    return { ok: false, canceled: false, message: 'Kein gültiger Zustand zum Exportieren.' };
  }
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'WächterOS-Daten exportieren',
    defaultPath: `waechteros-export-${timestampForFilename().slice(0, 10)}.json`,
    filters: [{ name: 'JSON', extensions: ['json'] }],
  });
  if (result.canceled || !result.filePath) {
    return { ok: false, canceled: true };
  }
  fs.writeFileSync(result.filePath, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
  return { ok: true, path: result.filePath };
}

async function importState() {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'WächterOS-Daten importieren',
    properties: ['openFile'],
    filters: [{ name: 'JSON', extensions: ['json'] }],
  });
  if (result.canceled || result.filePaths.length === 0) return null;

  try {
    const raw = fs.readFileSync(result.filePaths[0], 'utf8');
    const parsed = JSON.parse(raw);
    return isPlainObject(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Anhänge
// ---------------------------------------------------------------------------

function sanitizeDocId(docId) {
  const cleaned = String(docId == null ? '' : docId)
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 80);
  return cleaned || 'ohne-id';
}

async function pickAttachment(docId) {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Anhang auswählen',
    properties: ['openFile'],
    filters: [
      {
        name: 'Dokumente und Bilder',
        extensions: ['pdf', 'jpg', 'jpeg', 'png', 'gif', 'webp'],
      },
    ],
  });
  if (result.canceled || result.filePaths.length === 0) return null;

  const sourcePath = result.filePaths[0];
  const destDir = path.join(attachmentsDir(), sanitizeDocId(docId));
  fs.mkdirSync(destDir, { recursive: true });

  const originalName = path.basename(sourcePath);
  const ext = path.extname(originalName);
  const base = path.basename(originalName, ext) || 'anhang';

  let destName = originalName;
  let destPath = path.join(destDir, destName);
  let counter = 1;
  while (fs.existsSync(destPath)) {
    destName = `${base}-${counter}${ext}`;
    destPath = path.join(destDir, destName);
    counter += 1;
  }

  fs.copyFileSync(sourcePath, destPath);
  const size = fs.statSync(destPath).size;
  const relPath = path.relative(userDataDir(), destPath).split(path.sep).join('/');

  return { name: destName, path: relPath, size };
}

async function openAttachment(relPath) {
  const baseDir = path.resolve(userDataDir());
  const target = path.resolve(baseDir, String(relPath == null ? '' : relPath));

  // Ausbruch aus dem Datenordner (z. B. über ../) verhindern.
  if (target !== baseDir && !target.startsWith(baseDir + path.sep)) {
    return { ok: false, message: 'Anhang liegt außerhalb des WächterOS-Datenordners.' };
  }
  if (!fs.existsSync(target)) {
    return { ok: false, message: 'Anhang wurde nicht gefunden.' };
  }

  const errorMessage = await shell.openPath(target);
  if (errorMessage) return { ok: false, message: errorMessage };
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Fensterfunktionen
// ---------------------------------------------------------------------------

function printWindow() {
  if (!mainWindow) return Promise.resolve({ ok: false, message: 'Kein Fenster offen.' });
  return new Promise((resolve) => {
    mainWindow.webContents.print({ printBackground: true }, (success, failureReason) => {
      resolve(success ? { ok: true } : { ok: false, message: failureReason || 'Drucken abgebrochen.' });
    });
  });
}

function setFullscreen(value) {
  if (!mainWindow) return false;
  mainWindow.setFullScreen(Boolean(value));
  return mainWindow.isFullScreen();
}

function toggleFullscreen() {
  if (!mainWindow) return false;
  return setFullscreen(!mainWindow.isFullScreen());
}

// ---------------------------------------------------------------------------
// Update-Prüfung (nur Prüfung, kein Auto-Installieren)
// ---------------------------------------------------------------------------

function compareVersions(a, b) {
  const partsA = String(a).replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const partsB = String(b).replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const length = Math.max(partsA.length, partsB.length);
  for (let i = 0; i < length; i += 1) {
    const diff = (partsA[i] || 0) - (partsB[i] || 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

async function checkUpdate(token) {
  const currentVersion = app.getVersion();
  const releasesUrl = `https://github.com/${GITHUB_REPO}/releases/latest`;
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'WaechterOS',
  };
  const trimmedToken = typeof token === 'string' ? token.trim() : '';
  if (trimmedToken) headers.Authorization = `Bearer ${trimmedToken}`;

  let response;
  try {
    response = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
      headers,
    });
  } catch {
    return {
      ok: false,
      currentVersion,
      latestVersion: null,
      updateAvailable: false,
      url: releasesUrl,
      message:
        'Update-Prüfung nicht möglich (keine Verbindung zu GitHub). ' +
        'Du kannst die neueste Version auch manuell im GitHub-Repo unter „Releases“ nachsehen.',
    };
  }

  if (response.status === 401 || response.status === 403 || response.status === 404) {
    return {
      ok: false,
      currentVersion,
      latestVersion: null,
      updateAvailable: false,
      url: releasesUrl,
      message:
        'GitHub hat die Anfrage abgelehnt. Das Repo ist privat: Für die Prüfung ' +
        'im Programm wird ein read-only Token benötigt (wird nur lokal gespeichert), ' +
        'oder du lädst die neueste Version manuell im GitHub-Repo unter „Releases“ herunter.',
    };
  }

  if (!response.ok) {
    return {
      ok: false,
      currentVersion,
      latestVersion: null,
      updateAvailable: false,
      url: releasesUrl,
      message: `Update-Prüfung fehlgeschlagen (GitHub antwortete mit Status ${response.status}). ` +
        'Du kannst die neueste Version manuell im GitHub-Repo unter „Releases“ nachsehen.',
    };
  }

  let data;
  try {
    data = await response.json();
  } catch {
    return {
      ok: false,
      currentVersion,
      latestVersion: null,
      updateAvailable: false,
      url: releasesUrl,
      message: 'Die Antwort von GitHub konnte nicht gelesen werden.',
    };
  }

  const latestVersion = String(data.tag_name || '').replace(/^v/i, '') || null;
  const url = typeof data.html_url === 'string' && data.html_url ? data.html_url : releasesUrl;
  const updateAvailable = latestVersion
    ? compareVersions(latestVersion, currentVersion) > 0
    : false;

  return {
    ok: true,
    currentVersion,
    latestVersion,
    updateAvailable,
    url,
    message: updateAvailable
      ? `Eine neuere Version (${latestVersion}) ist verfügbar. Lade den Installer im GitHub-Repo herunter und installiere ihn über die vorhandene Version – deine Daten bleiben erhalten.`
      : `Du hast bereits die neueste Version (${currentVersion}).`,
  };
}

// ---------------------------------------------------------------------------
// Externe Links (nur GitHub)
// ---------------------------------------------------------------------------

async function openExternal(url) {
  let parsed;
  try {
    parsed = new URL(String(url == null ? '' : url));
  } catch {
    return { ok: false, message: 'Ungültige Adresse.' };
  }
  if (parsed.protocol !== 'https:' || parsed.hostname !== 'github.com') {
    return {
      ok: false,
      message: 'Externe Links sind aus WächterOS nur zu https://github.com/ erlaubt.',
    };
  }
  await shell.openExternal(parsed.toString());
  return { ok: true };
}

// ---------------------------------------------------------------------------
// IPC
// ---------------------------------------------------------------------------

ipcMain.handle('state:load', () => loadState());
ipcMain.handle('state:save', (_event, state) => saveState(state));
ipcMain.handle('state:export', (_event, state) => exportState(state));
ipcMain.handle('state:import', () => importState());
ipcMain.handle('attachment:pick', (_event, docId) => pickAttachment(docId));
ipcMain.handle('attachment:open', (_event, relPath) => openAttachment(relPath));
ipcMain.handle('app:print', () => printWindow());
ipcMain.handle('app:toggle-fullscreen', () => toggleFullscreen());
ipcMain.handle('app:set-fullscreen', (_event, value) => setFullscreen(value));
ipcMain.handle('app:version', () => app.getVersion());
ipcMain.handle('app:data-path', () => userDataDir());
ipcMain.handle('app:check-update', (_event, token) => checkUpdate(token));
ipcMain.handle('app:open-external', (_event, url) => openExternal(url));

// ---------------------------------------------------------------------------
// Fenster und Menü
// ---------------------------------------------------------------------------

function buildMenu() {
  const template = [
    {
      label: 'Datei',
      submenu: [{ label: 'Beenden', role: 'quit' }],
    },
    {
      label: 'Ansicht',
      submenu: [
        {
          label: 'Vollbild',
          accelerator: 'F11',
          click: () => toggleFullscreen(),
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    title: 'WächterOS',
    backgroundColor: '#c0c0c0',
    fullscreen: fullscreenStartWanted(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Keine Navigation zu anderen Seiten, keine neuen Fenster, keine Webviews.
  mainWindow.webContents.on('will-navigate', (event) => {
    event.preventDefault();
  });
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-attach-webview', (event) => {
    event.preventDefault();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.loadFile(path.join(__dirname, 'src', 'renderer', 'index.html'));
}

// Nur eine laufende Instanz: Ein zweiter Start bringt das Fenster nach vorn.
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    buildMenu();
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
