import {
  app,
  BrowserWindow,
  shell,
  Tray,
  Menu,
  nativeImage,
  globalShortcut,
  Notification,
  protocol,
  net,
  session,
  dialog,
  powerMonitor,
  nativeTheme,
} from 'electron';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import os from 'node:os';
import { APP_ORIGIN, resolveAppRequest } from './appProtocol';
import { PRODUCTION_CSP, developmentCsp, withCsp } from './csp';
import { isAllowedNavigation, isAllowedPermission, isExternalLink } from './security';
import { getDatabase, closeDatabase } from './database/connection';
import { migrateLegacyData } from './database/migrations';
import { migrate } from './database/migrationRunner';
import { registerDatabaseHandlers } from './database/ipcHandlers';
import { handle } from './ipc';
import { crashAction, recordReload } from './crashRecovery';
import { forwardPowerEvents } from './power';
import { registerDataHandlers } from './dataHandlers';
import { createLogger, initLogging, logFilePath } from './logger';
import { buildIssueUrl } from './reportProblem';
import pkg from '../../package.json';
import { onceEver } from './once';
import { savedCloseAction } from './closeAction';
import {
  commandFromArgv,
  jumpListTasks,
  sessionControls,
  statusLine,
  taskbarProgress,
  thumbnailControls,
  windowTitle,
  type Glyph,
} from './sessionControls';
import { glyphBitmap } from './glyphs';
import { chromeColors, savedThemeSource, titleBarOverlay } from './windowChrome';
import {
  createUpdateController,
  unsupportedReason,
  type UpdateController,
  type Updater,
} from './updates';
import {
  APP_ID,
  TOAST_ACTIVATOR_CLSID,
  keepStartMenuShortcut,
  type ShortcutKeeper,
} from './startMenuShortcut';
import type { UpdateStatus } from '../ipc/contract';
import {
  IDLE_STATUS,
  type TimerCommand,
  type TimerStatus,
} from '../../src/features/timer/commands';

const log = createLogger('main');

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// The built directory structure
//
// ├─┬ dist-electron
// │ ├─┬ main
// │ │ └── index.js    > Electron-Main
// │ └─┬ preload
// │   └── index.mjs   > Preload-Scripts
// ├─┬ dist
// │ └── index.html    > Electron-Renderer
//
process.env.APP_ROOT = path.join(__dirname, '../..');

export const MAIN_DIST = path.join(process.env.APP_ROOT, 'dist-electron');
export const RENDERER_DIST = path.join(process.env.APP_ROOT, 'dist');
export const VITE_DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL;

process.env.VITE_PUBLIC = VITE_DEV_SERVER_URL
  ? path.join(process.env.APP_ROOT, 'public')
  : RENDERER_DIST;

// Disable GPU Acceleration for Windows 7
if (os.release().startsWith('6.1')) app.disableHardwareAcceleration();

// Who Windows takes this for: its notifications, taskbar button and jump list. A run from
// source is an app of its own, so it never mixes with an installed copy
if (process.platform === 'win32') {
  app.setAppUserModelId(app.isPackaged ? APP_ID : `${APP_ID}.dev`);
  app.setToastActivatorCLSID(TOAST_ACTIVATOR_CLSID);
}

// Let automated tests run against a throwaway profile instead of the user's
// real database. Must happen before anything reads `userData` (including the
// single-instance lock below).
if (process.env.FOCUS_USER_DATA_DIR) {
  app.setPath('userData', process.env.FOCUS_USER_DATA_DIR);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}

initLogging();

// The packaged renderer is served from `app://bundle/...`. Registering it as a
// standard, secure scheme gives the page a real origin, so module scripts,
// fetch and storage work with web security enabled. Must run before `ready`.
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

// Every webContents (including any created later): no <webview>, no new windows.
app.on('web-contents-created', (_event, contents) => {
  contents.on('will-attach-webview', (event) => event.preventDefault());
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
});

app.whenReady().then(() => {
  // Initialize SQLite database before creating window
  try {
    const db = getDatabase();
    const migration = migrate(db, path.join(app.getPath('userData'), 'backups'));
    if (migration.applied.length > 0) {
      log.info(
        `Database migrated from v${migration.from} to v${migration.to}` +
          (migration.backup ? `; backup at ${migration.backup}` : ''),
      );
    }
    if (migration.newerThanApp) {
      log.warn(`Database schema v${migration.from} is newer than this app understands`);
    }
    migrateLegacyData(db);
    registerDatabaseHandlers(db);
    registerDataHandlers(db, () => win);
    log.info('SQLite database initialized');
  } catch (err) {
    log.error('Failed to initialize database:', err);
  }

  protocol.handle('app', async (request) => {
    const filePath = resolveAppRequest(request.url, RENDERER_DIST);
    if (!filePath) return new Response('Not found', { status: 404 });
    return withCsp(await net.fetch(pathToFileURL(filePath).toString()), PRODUCTION_CSP);
  });

  if (VITE_DEV_SERVER_URL) {
    const devCsp = developmentCsp(VITE_DEV_SERVER_URL);
    session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
      callback({
        responseHeaders: { ...details.responseHeaders, 'Content-Security-Policy': [devCsp] },
      });
    });
  }
  // Deny every web permission except notifications (no camera, mic, location, ...)
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) =>
    callback(isAllowedPermission(permission)),
  );
  session.defaultSession.setPermissionCheckHandler((_wc, permission) =>
    isAllowedPermission(permission),
  );

  // No File / Edit / View menu: the app has its own controls, and it would offer developer tools
  Menu.setApplicationMenu(null);
  createWindow();
  setUpJumpList();
  if (app.isPackaged && !isTestRun) {
    shortcuts = keepStartMenuShortcut(app.getPath('appData'), process.execPath, shell, log);
  }
  void setUpUpdates();
});

let win: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;
/** The focus timer as the renderer last reported it. */
let timerStatus: TimerStatus = IDLE_STATUS;
/** A jump-list task that started the app, handed to the renderer once it asks. */
let launchCommand: TimerCommand | null = commandFromArgv(process.argv);
const preload = path.join(__dirname, '../preload/index.cjs');

function getIconPath(iconName: string): string {
  if (app.isPackaged) {
    // In production, icons are in extraResources/icons
    return path.join(process.resourcesPath, 'icons', iconName);
  } else {
    // In development, icons are in the build folder
    return path.join(process.env.APP_ROOT!, 'build', iconName);
  }
}

function createTrayIcon(): Electron.NativeImage {
  // Use .ico for Windows tray (better support), .png for others
  const iconName = process.platform === 'win32' ? 'hour_glass.ico' : 'hour_glass.png';
  const iconPath = getIconPath(iconName);
  const icon = nativeImage.createFromPath(iconPath);
  if (process.platform === 'darwin') {
    icon.setTemplateImage(true);
  }
  return icon;
}

function createAppIcon(): Electron.NativeImage {
  const iconPath = getIconPath('hour_glass.png');
  return nativeImage.createFromPath(iconPath);
}

function showWindow() {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

/** Asks the renderer to run a timer command; it decides what that means right now. */
function sendCommand(command: TimerCommand) {
  if (win && !win.isDestroyed()) win.webContents.send('timer-command', command);
}

/** The tray menu: the timer's state and controls first, then the window and the app. */
function trayMenu(): Electron.Menu {
  return Menu.buildFromTemplate([
    { label: `Focus Sessions: ${statusLine(timerStatus)}`, enabled: false },
    { type: 'separator' },
    ...sessionControls(timerStatus).map(
      ({ command, label }): Electron.MenuItemConstructorOptions => ({
        label,
        click: () => sendCommand(command),
      }),
    ),
    { type: 'separator' },
    {
      label: 'Show or hide the window',
      click: () => (win?.isVisible() ? win.hide() : showWindow()),
    },
    {
      label: 'History',
      click: () => {
        win?.webContents.send('tray-open-history');
        showWindow();
      },
    },
    {
      label: 'Settings',
      click: () => {
        win?.webContents.send('tray-open-settings');
        showWindow();
      },
    },
    { type: 'separator' },
    {
      label: 'Quit',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);
}

const glyphImages = new Map<string, Electron.NativeImage>();

/** A thumbnail-button symbol, light or dark to suit the taskbar. */
function glyphImage(glyph: Glyph): Electron.NativeImage {
  const dark = nativeTheme.shouldUseDarkColorsForSystemIntegratedUI;
  const key = `${glyph}:${dark}`;
  let image = glyphImages.get(key);
  if (!image) {
    const rgb: [number, number, number] = dark ? [250, 250, 250] : [32, 32, 32];
    // Drawn at 32 px for 200% displays; Windows scales it down for smaller ones
    image = nativeImage.createFromBitmap(glyphBitmap(glyph, 32, rgb), {
      width: 32,
      height: 32,
      scaleFactor: 2,
    });
    glyphImages.set(key, image);
  }
  return image;
}

/** Shows the timer outside the window: tray, taskbar button and window title. */
function applyTimerStatus() {
  if (tray) {
    tray.setToolTip(windowTitle(timerStatus));
    tray.setContextMenu(trayMenu());
  }
  if (!win || win.isDestroyed()) return;
  win.setTitle(windowTitle(timerStatus));
  const { progress, mode } = taskbarProgress(timerStatus);
  win.setProgressBar(progress, { mode });
  if (process.platform === 'win32') {
    win.setThumbarButtons(
      thumbnailControls(timerStatus).map(({ command, label, glyph }) => ({
        tooltip: label,
        icon: glyphImage(glyph),
        click: () => sendCommand(command),
      })),
    );
  }
}

/**
 * The taskbar button's jump list: start focus or a break without opening the
 * window. Each task launches the app again with a flag; the single-instance
 * lock hands it to the running app (`second-instance`) or, if none is
 * running, this one starts with it (`launchCommand`).
 */
function setUpJumpList() {
  // Tests and throwaway profiles share the real app's taskbar identity; leave its jump list alone
  if (process.platform !== 'win32') return;
  if (process.env.NODE_ENV === 'test' || process.env.FOCUS_USER_DATA_DIR) return;
  // Unpackaged, electron.exe needs the app's folder before the flag
  const baseArgs = process.defaultApp ? [process.env.APP_ROOT!] : [];
  app.setUserTasks(jumpListTasks(process.execPath, baseArgs));
}

function createTray() {
  tray = new Tray(createTrayIcon());
  applyTimerStatus();

  tray.on('click', () => {
    if (win) {
      if (win.isVisible()) {
        win.hide();
      } else {
        if (win.isMinimized()) win.restore();
        win.show();
        win.focus();
      }
    }
  });
}

function setupGlobalShortcuts() {
  globalShortcut.register('CommandOrControl+Shift+Alt+T', () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.show();
      win.focus();
    }
  });

  // Ctrl+Shift+Alt+S rather than Ctrl+Shift+S: a global shortcut captures the chord in every
  // other app, and Ctrl+Shift+S is Save As almost everywhere.
  globalShortcut.register('CommandOrControl+Shift+Alt+S', () => sendCommand('start-focus'));
}

async function createWindow() {
  // Windows draws its own parts of the app (the window buttons, context menus) in the app's theme
  try {
    nativeTheme.themeSource = savedThemeSource(getDatabase());
  } catch (error) {
    log.warn('Could not read the theme setting:', error);
  }
  const chrome = chromeColors(nativeTheme.shouldUseDarkColors);
  win = new BrowserWindow({
    title: windowTitle(IDLE_STATUS),
    width: 1000,
    height: 800,
    minWidth: 600,
    minHeight: 500,
    icon: createAppIcon(),
    show: false,
    // The app draws the title strip; Windows keeps its buttons, in the app's colours
    titleBarStyle: 'hidden',
    titleBarOverlay: titleBarOverlay(chrome),
    backgroundColor: chrome.color,
    webPreferences: {
      preload,
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      webviewTag: false,
      // The focus timer must tick on time while the window is hidden in the tray
      backgroundThrottling: false,
    },
  });

  if (VITE_DEV_SERVER_URL) {
    win.loadURL(VITE_DEV_SERVER_URL);
    // Open devTool if the app is not packaged
    win.webContents.openDevTools();
  } else {
    win.loadURL(`${APP_ORIGIN}/index.html`);
  }

  // Show window when ready
  win.once('ready-to-show', () => {
    if (win) {
      win.show();

      if (process.platform === 'darwin') {
        win.setVisibleOnAllWorkspaces(true);
      }
    }
  });
  // Thumbnail buttons belong to the taskbar button, which a hidden window doesn't have
  win.on('show', applyTimerStatus);
  // Thumbnail symbols follow the taskbar between light and dark
  nativeTheme.on('updated', applyTimerStatus);

  // Closing hides the window to the tray, unless the user chose to quit instead
  win.on('close', (event) => {
    if (!isQuitting && savedCloseAction(getDatabase()) === 'quit') {
      isQuitting = true;
      return;
    }
    if (!isQuitting) {
      event.preventDefault();
      if (win) {
        win.hide();
      }
      // The first time, say where the window went: closing only hides it
      onceEver(app.getPath('userData'), 'tray-hint-shown', () =>
        tray?.displayBalloon({
          iconType: 'info',
          title: 'Focus Sessions is still running',
          content: 'Your timer keeps going in the tray. To quit, right-click this icon.',
        }),
      );
      return false;
    }
  });

  // The window only ever shows the app; https links open in the default browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isExternalLink(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  // Test runs play no sound on the desktop they share (see isTestRun)
  if (process.env.NODE_ENV === 'test') win.webContents.setAudioMuted(true);
  watchRendererHealth(win);
  forwardPowerEvents(powerMonitor, win, log);

  win.webContents.on('will-navigate', (event, url) => {
    if (!isAllowedNavigation(url, VITE_DEV_SERVER_URL)) {
      event.preventDefault();
      log.warn('Blocked navigation to', url);
    }
  });

  // Setup global shortcuts and tray
  setupGlobalShortcuts();
  createTray();
}

let recentReloads: number[] = [];

/**
 * Recovers from renderer crashes by reloading (the recovery banner then offers
 * the interrupted session), and asks the user once crashes repeat.
 */
function watchRendererHealth(window: BrowserWindow) {
  window.webContents.on('render-process-gone', async (_event, details) => {
    const now = Date.now();
    const action = crashAction(details.reason, recentReloads, now);
    log.error(
      `Renderer process gone (${details.reason}, exit code ${details.exitCode}); ${action}`,
    );
    if (action === 'ignore' || window.isDestroyed()) return;

    if (action === 'ask') {
      const { response } = await dialog.showMessageBox(window, {
        type: 'error',
        title: 'Focus Sessions',
        message: 'Focus Sessions keeps crashing.',
        detail: `Your progress is saved. The log is at ${logFilePath()}.`,
        buttons: ['Reload', 'Quit'],
        defaultId: 0,
        cancelId: 1,
      });
      if (response === 1) {
        isQuitting = true;
        app.quit();
        return;
      }
    }
    if (window.isDestroyed()) return;
    recentReloads = recordReload(recentReloads, now);
    window.webContents.reload();
  });

  window.webContents.on('unresponsive', () => log.warn('Renderer is unresponsive'));
  window.webContents.on('responsive', () => log.info('Renderer is responsive again'));
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  isQuitting = true;
  globalShortcut.unregisterAll();
  closeDatabase();
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  shortcuts?.check();
});

app.on('second-instance', (_event, argv) => {
  // A jump-list task: run it without bringing the window up
  const command = commandFromArgv(argv);
  if (command) sendCommand(command);
  // Opening the app again shows the one already running
  else showWindow();
});

app.on('activate', () => {
  const allWindows = BrowserWindow.getAllWindows();
  if (allWindows.length) {
    allWindows[0].show();
    allWindows[0].focus();
  } else {
    createWindow();
  }
});

// The title strip's colours, and the theme for what Windows draws, as the app's theme changes
handle('window:setChrome', ({ theme, color, symbolColor }) => {
  nativeTheme.themeSource = theme;
  if (!win || win.isDestroyed()) return;
  win.setTitleBarOverlay(titleBarOverlay({ color, symbolColor }));
  win.setBackgroundColor(color);
});

// The renderer owns the timer and reports each change
handle('timer:status', (status) => {
  timerStatus = status;
  applyTimerStatus();
});

handle('app:takeLaunchCommand', () => {
  const command = launchCommand;
  launchCommand = null;
  return command;
});

// Report a problem: show the log file and open a pre-filled GitHub issue to attach it to
handle('app:reportProblem', async () => {
  shell.showItemInFolder(logFilePath());
  await shell.openExternal(
    buildIssueUrl(pkg.bugs.url, {
      appVersion: app.getVersion(),
      electronVersion: process.versions.electron,
      osVersion: os.release(),
    }),
  );
});

let updates: UpdateController | null = null;

const updateStatus = (): UpdateStatus => ({
  currentVersion: app.getVersion(),
  state: updates?.state() ?? { status: 'idle' },
});

/**
 * Checks GitHub Releases for a newer version and downloads it in the
 * background; it installs when the app quits, or sooner from the app's
 * prompt (never during a session). Run from source or as the portable .exe,
 * the app doesn't update itself.
 */
async function setUpUpdates() {
  const reason = unsupportedReason({
    isPackaged: app.isPackaged,
    portableFile: process.env.PORTABLE_EXECUTABLE_FILE,
    nodeEnv: process.env.NODE_ENV,
  });
  let updater: Updater | null = null;
  if (!reason) {
    try {
      // Loaded only in the installed app, after the window is up
      const { autoUpdater } = (await import('electron-updater')).default;
      autoUpdater.logger = createLogger('updater');
      updater = autoUpdater as unknown as Updater;
    } catch (error) {
      log.error('Failed to load the updater:', error);
    }
  }
  updates = createUpdateController({
    updater,
    reason,
    onChange: () => {
      if (win && !win.isDestroyed()) win.webContents.send('update-status', updateStatus());
    },
    inSession: () => timerStatus.phase === 'running' || timerStatus.phase === 'paused',
    log: createLogger('updates'),
  });
}

handle('update:getStatus', updateStatus);
handle('update:check', () => updates?.check(true));
handle('update:install', () => updates?.install() ?? false);

/** Keeps the Start menu shortcut on the installed app; null when run from source or in a test. */
let shortcuts: ShortcutKeeper | null = null;

/** The notification on screen, kept so its button and click events still arrive. */
let shownNotification: Notification | null = null;

/**
 * Test runs (NODE_ENV=test) share the desktop with the person's own copy of the
 * app: they show no Windows notifications and play no sound. Notifications are
 * kept here instead, for the e2e suite to read.
 */
const isTestRun = process.env.NODE_ENV === 'test';
const testNotifications: unknown[] = [];
if (isTestRun) {
  (globalThis as { __focusNotifications?: unknown[] }).__focusNotifications = testNotifications;
}

handle('session-notification', ({ title, body, actions = [], sticky = false }) => {
  if (isTestRun) {
    testNotifications.push({ title, body, actions, sticky });
    return;
  }
  const notification = new Notification({
    title,
    body,
    icon: getIconPath('hour_glass.png'),
    urgency: 'critical',
    // The app plays its own sound for each moment (or none, if sounds are off)
    silent: true,
    // Waiting for the user: stays until they answer, rather than slipping into Action Center
    timeoutType: sticky ? 'never' : 'default',
    actions: actions.map(({ label }) => ({ type: 'button', text: label })),
  });
  notification.on('action', (details) => {
    const action = actions[details.actionIndex];
    if (action) sendCommand(action.command);
  });
  notification.on('click', showWindow);
  notification.on('close', () => {
    if (shownNotification === notification) shownNotification = null;
  });
  shownNotification?.close();
  shownNotification = notification;
  notification.show();
  shortcuts?.notified();

  // Flash taskbar as additional visual cue when window is not focused
  if (win && !win.isFocused()) {
    win.flashFrame(true);
    setTimeout(() => {
      if (win) win.flashFrame(false);
    }, 5000);
  }
});
