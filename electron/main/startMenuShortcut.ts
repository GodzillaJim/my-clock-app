import fs from 'node:fs';
import path from 'node:path';
import type { Shell, ShortcutDetails } from 'electron';

/**
 * Keeps the Start menu shortcut pointing at the installed app.
 *
 * Windows only shows notifications for an app with a Start menu shortcut, so
 * Electron makes sure of one: the first time any copy notifies, it rewrites
 * `Focus Sessions.lnk` to point at itself. The portable .exe runs from a
 * temporary folder, so that left an installed app with a dead shortcut, and
 * updates keep a shortcut as they find it (even opening it to restart).
 *
 * The installed app therefore repairs its shortcut at launch, and any other
 * copy puts back what was there before it notified. Both use the installer's
 * app ID, so notifications work through the installed app's shortcut.
 */

/** Windows' name for the app: `appId` in electron-builder.json, which the installer uses. */
export const APP_ID = 'com.focussessions.app';

/** Fixed, or Electron registers a new random one with Windows on each run. */
export const TOAST_ACTIVATOR_CLSID = '{AE40A821-824A-4081-8DDA-329067B29020}';

const same = (a: string, b: string) =>
  path.win32.normalize(a).toLowerCase() === path.win32.normalize(b).toLowerCase();

const pointingAt = (target: string): ShortcutDetails => ({
  target,
  cwd: path.win32.dirname(target),
  args: '',
  icon: target,
  iconIndex: 0,
  appUserModelId: APP_ID,
  toastActivatorClsid: TOAST_ACTIVATOR_CLSID,
});

export interface Copy {
  /** The running .exe. */
  exe: string;
  installed: boolean;
  /** The portable .exe the person opened; `exe` is then a temporary copy of it. */
  portableFile?: string;
}

/** Which copy of the app `exe` is. Only the installer puts an uninstaller beside it. */
export const runningCopy = (exe: string, portableFile?: string): Copy => ({
  exe,
  installed: fs.existsSync(path.join(path.dirname(exe), `Uninstall ${path.basename(exe)}`)),
  portableFile,
});

/** What the shortcut should be instead of `current`, or null to leave it alone. */
export function shortcutRepair(
  copy: Copy,
  current: ShortcutDetails | null,
  before: ShortcutDetails | null,
  exists: (file: string) => boolean,
): ShortcutDetails | null {
  // None: the person removed it, or Electron has yet to make one
  if (!current) return null;
  const isMine = same(current.target, copy.exe);
  if (copy.installed) {
    return isMine && current.appUserModelId === APP_ID ? null : pointingAt(copy.exe);
  }
  if (!isMine) return null;
  if (before && !same(before.target, copy.exe) && exists(before.target)) {
    return { ...before, appUserModelId: APP_ID };
  }
  return copy.portableFile ? pointingAt(copy.portableFile) : null;
}

/** When to look again after a notification: Electron rewrites the shortcut in its own time. */
export const CHECK_AFTER_MS = [1_000, 5_000, 30_000];

/** Electron and Windows, as the keeper needs them (fakes in tests). */
export interface ShortcutAccess {
  /** The shortcut's details, or null if there is none. */
  read: () => ShortcutDetails | null;
  write: (details: ShortcutDetails) => void;
  exists: (file: string) => boolean;
}

/** The shortcut the installer makes, and Electron rewrites: both name it after the product. */
export function startMenuShortcut(
  appData: string,
  shell: Pick<Shell, 'readShortcutLink' | 'writeShortcutLink'>,
  log: { info: (message: string) => void; warn: (message: string) => void },
): ShortcutAccess {
  const link = path.join(appData, 'Microsoft/Windows/Start Menu/Programs/Focus Sessions.lnk');
  return {
    read: () => {
      try {
        return shell.readShortcutLink(link);
      } catch {
        return null; // There is none
      }
    },
    write: (details) => {
      if (shell.writeShortcutLink(link, 'replace', details)) {
        log.info(`Start menu shortcut put back: ${details.target}`);
      } else {
        log.warn(`Start menu shortcut could not be put back: ${details.target}`);
      }
    },
    exists: fs.existsSync,
  };
}

export type ShortcutKeeper = ReturnType<typeof createShortcutKeeper>;

/** Repairs the shortcut now if it needs it, and returns the keeper for later. */
export function keepStartMenuShortcut(
  appData: string,
  exe: string,
  shell: Parameters<typeof startMenuShortcut>[1],
  log: Parameters<typeof startMenuShortcut>[2],
): ShortcutKeeper {
  const copy = runningCopy(exe, process.env.PORTABLE_EXECUTABLE_FILE);
  const keeper = createShortcutKeeper(copy, startMenuShortcut(appData, shell, log));
  keeper.check();
  return keeper;
}

/** `check` runs at launch and on quit; `notified` after each notification. */
export function createShortcutKeeper(copy: Copy, { read, write, exists }: ShortcutAccess) {
  const before = read();
  let watching = false;
  const check = () => {
    const repair = shortcutRepair(copy, read(), before, exists);
    if (repair) write(repair);
  };
  return {
    check,
    notified: () => {
      // Electron does it once per run
      if (watching) return;
      watching = true;
      for (const delay of CHECK_AFTER_MS) setTimeout(check, delay).unref?.();
    },
  };
}
