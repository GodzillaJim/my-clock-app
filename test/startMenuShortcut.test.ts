import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ShortcutDetails } from 'electron';
import builder from '../electron-builder.json';
import {
  APP_ID,
  CHECK_AFTER_MS,
  createShortcutKeeper,
  keepStartMenuShortcut,
  runningCopy,
  shortcutRepair,
  startMenuShortcut,
  type Copy,
} from '../electron/main/startMenuShortcut';

const INSTALLED = 'C:\\Programs\\Focus Sessions\\Focus Sessions.exe';
const PORTABLE = 'D:\\Tools\\FocusSessions-portable.exe';
const TEMP = 'C:\\Temp\\ns1\\app\\Focus Sessions.exe';

const installed: Copy = { exe: INSTALLED, installed: true };
const portable: Copy = { exe: TEMP, installed: false, portableFile: PORTABLE };
const link = (target: string, appUserModelId = APP_ID): ShortcutDetails => ({
  target,
  appUserModelId,
});
const always = () => true;

it('uses the ID the installer gives its shortcuts', () => {
  expect(APP_ID).toBe(builder.appId);
});

describe('shortcutRepair', () => {
  it('points a taken-over shortcut back at the installed app', () => {
    expect(shortcutRepair(installed, link(TEMP), null, always)).toMatchObject({
      target: INSTALLED,
      cwd: 'C:\\Programs\\Focus Sessions',
      appUserModelId: APP_ID,
    });
    // The ID that 0.3.0 and earlier left on it
    expect(
      shortcutRepair(installed, link(INSTALLED, 'focus-sessions'), null, always),
    ).toMatchObject({ appUserModelId: APP_ID });
  });

  it('leaves a good shortcut, and one the person removed, alone', () => {
    expect(shortcutRepair(installed, link(INSTALLED.toUpperCase()), null, always)).toBeNull();
    expect(shortcutRepair(installed, null, null, always)).toBeNull();
    expect(shortcutRepair(portable, link(INSTALLED), link(INSTALLED), always)).toBeNull();
  });

  it('gives the shortcut back when another copy takes it', () => {
    const before = { ...link(INSTALLED), icon: INSTALLED };
    expect(shortcutRepair(portable, link(TEMP), before, always)).toEqual(before);
  });

  it('points at the portable .exe, not its temporary copy, when nothing is installed', () => {
    expect(shortcutRepair(portable, link(TEMP), null, always)).toMatchObject({ target: PORTABLE });
    const gone = link(INSTALLED);
    expect(shortcutRepair(portable, link(TEMP), gone, () => false)).toMatchObject({
      target: PORTABLE,
    });
    expect(shortcutRepair({ exe: TEMP, installed: false }, link(TEMP), null, always)).toBeNull();
  });
});

describe('runningCopy', () => {
  it('knows the installed app by the uninstaller beside it', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'focus-copy-'));
    const exe = path.join(dir, 'Focus Sessions.exe');
    expect(runningCopy(exe, PORTABLE)).toEqual({ exe, installed: false, portableFile: PORTABLE });
    fs.writeFileSync(path.join(dir, 'Uninstall Focus Sessions.exe'), '');
    expect(runningCopy(exe).installed).toBe(true);
    fs.rmSync(dir, { recursive: true });
  });
});

describe('startMenuShortcut', () => {
  const log = { info: vi.fn(), warn: vi.fn() };
  const shell = { readShortcutLink: vi.fn(), writeShortcutLink: vi.fn() };
  const file = path.join('A', 'Microsoft/Windows/Start Menu/Programs/Focus Sessions.lnk');

  it('reads the shortcut, or null when there is none', () => {
    const access = startMenuShortcut('A', shell, log);
    shell.readShortcutLink.mockReturnValueOnce(link(INSTALLED));
    expect(access.read()).toEqual(link(INSTALLED));
    expect(shell.readShortcutLink).toHaveBeenCalledWith(file);
    shell.readShortcutLink.mockImplementationOnce(() => {
      throw new Error('Failed to read shortcut link');
    });
    expect(access.read()).toBeNull();
  });

  it('replaces the shortcut, and logs how that went', () => {
    const access = startMenuShortcut('A', shell, log);
    shell.writeShortcutLink.mockReturnValueOnce(true).mockReturnValueOnce(false);
    access.write(link(INSTALLED));
    access.write(link(INSTALLED));
    expect(shell.writeShortcutLink).toHaveBeenCalledWith(file, 'replace', link(INSTALLED));
    expect(log.info).toHaveBeenCalledTimes(1);
    expect(log.warn).toHaveBeenCalledTimes(1);
  });
});

it('repairs the installed app’s shortcut at launch', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'focus-copy-'));
  const exe = path.join(dir, 'Focus Sessions.exe');
  fs.writeFileSync(path.join(dir, 'Uninstall Focus Sessions.exe'), '');
  const shell = {
    readShortcutLink: vi.fn(() => link(TEMP, 'focus-sessions')),
    writeShortcutLink: vi.fn(() => true),
  };
  keepStartMenuShortcut('A', exe, shell, { info: vi.fn(), warn: vi.fn() });
  expect(shell.writeShortcutLink).toHaveBeenCalledWith(
    expect.any(String),
    'replace',
    expect.objectContaining({ target: exe, appUserModelId: APP_ID }),
  );
  fs.rmSync(dir, { recursive: true });
});

describe('createShortcutKeeper', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('puts the shortcut back however late Electron rewrites it', () => {
    let current: ShortcutDetails | null = link(INSTALLED);
    const write = vi.fn((details: ShortcutDetails) => void (current = details));
    const keeper = createShortcutKeeper(portable, { read: () => current, write, exists: always });
    keeper.check();
    keeper.notified();
    keeper.notified();
    vi.advanceTimersByTime(CHECK_AFTER_MS[0]);
    expect(write).not.toHaveBeenCalled();

    current = link(TEMP);
    vi.advanceTimersByTime(CHECK_AFTER_MS[2]);
    expect(current.target).toBe(INSTALLED);
    expect(write).toHaveBeenCalledTimes(1);

    // Or only by the time the app quits
    current = link(TEMP);
    keeper.check();
    expect(current.target).toBe(INSTALLED);
  });
});
