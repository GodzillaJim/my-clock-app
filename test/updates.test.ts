import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import {
  CHECK_INTERVAL_MS,
  createUpdateController,
  FIRST_CHECK_MS,
  nextUpdateState,
  unsupportedReason,
  type Updater,
} from '../electron/main/updates';
import type { UpdateState } from '../electron/ipc/contract';

describe('unsupportedReason', () => {
  it('updates only the installed app', () => {
    const installed = { isPackaged: true, portableFile: undefined, nodeEnv: 'production' };
    expect(unsupportedReason(installed)).toBeNull();
    expect(unsupportedReason({ ...installed, isPackaged: false })).toBe('development');
    expect(unsupportedReason({ ...installed, nodeEnv: 'test' })).toBe('development');
    expect(unsupportedReason({ ...installed, portableFile: 'C:\\Focus.exe' })).toBe('portable');
  });
});

describe('nextUpdateState', () => {
  const idle: UpdateState = { status: 'idle' };

  it('follows a check through download to ready', () => {
    let state = nextUpdateState(idle, { type: 'checking', manual: false });
    expect(state).toEqual({ status: 'checking', manual: false });
    state = nextUpdateState(state, { type: 'available', version: '0.2.0' });
    expect(state).toEqual({ status: 'downloading', version: '0.2.0', percent: 0 });
    state = nextUpdateState(state, { type: 'progress', percent: 41.6 });
    expect(state).toEqual({ status: 'downloading', version: '0.2.0', percent: 42 });
    state = nextUpdateState(state, { type: 'downloaded', version: '0.2.0' });
    expect(state).toEqual({ status: 'ready', version: '0.2.0' });
  });

  it('stays ready, and keeps a download on screen through a background check', () => {
    const ready: UpdateState = { status: 'ready', version: '0.2.0' };
    expect(nextUpdateState(ready, { type: 'checking', manual: true })).toBe(ready);
    expect(nextUpdateState(ready, { type: 'error', message: 'x', manual: true })).toBe(ready);
    const downloading: UpdateState = { status: 'downloading', version: '0.2.0', percent: 10 };
    expect(nextUpdateState(downloading, { type: 'checking', manual: false })).toBe(downloading);
  });

  it('reports errors only for a check the user asked for', () => {
    const checking: UpdateState = { status: 'checking', manual: false };
    expect(nextUpdateState(checking, { type: 'error', message: 'offline', manual: false })).toEqual(
      idle,
    );
    const upToDate: UpdateState = { status: 'up-to-date', checkedAt: 1 };
    expect(nextUpdateState(upToDate, { type: 'error', message: 'offline', manual: false })).toBe(
      upToDate,
    );
    expect(nextUpdateState(checking, { type: 'error', message: 'offline', manual: true })).toEqual({
      status: 'error',
      message: 'offline',
    });
  });

  it('never changes an unsupported copy', () => {
    const portable: UpdateState = { status: 'unsupported', reason: 'portable' };
    expect(nextUpdateState(portable, { type: 'checking', manual: true })).toBe(portable);
  });
});

/** electron-updater's autoUpdater, as far as the controller uses it. */
function fakeUpdater() {
  const emitter = new EventEmitter();
  const updater = Object.assign(emitter, {
    autoDownload: false,
    autoInstallOnAppQuit: false,
    checkForUpdates: vi.fn(async () => {
      emitter.emit('checking-for-update');
    }),
    quitAndInstall: vi.fn(),
  });
  return updater as typeof updater & Updater;
}

function setUp(inSession = false) {
  const updater = fakeUpdater();
  const timers: { fn: () => void; ms: number }[] = [];
  const changes: UpdateState[] = [];
  const controller = createUpdateController({
    updater,
    reason: null,
    onChange: (state) => changes.push(state),
    inSession: () => inSession,
    now: () => 1000,
    log: { info: () => {}, warn: () => {} },
    schedule: {
      setTimeout: (fn, ms) => timers.push({ fn, ms }),
      setInterval: (fn, ms) => timers.push({ fn, ms }),
      clear: () => {},
    },
  });
  return { updater, timers, changes, controller };
}

describe('createUpdateController', () => {
  it('downloads by itself and installs on quit', () => {
    const { updater } = setUp();
    expect(updater.autoDownload).toBe(true);
    expect(updater.autoInstallOnAppQuit).toBe(true);
  });

  it('checks soon after launch and then every few hours', async () => {
    const { updater, timers } = setUp();
    expect(timers.map((t) => t.ms)).toEqual([FIRST_CHECK_MS, CHECK_INTERVAL_MS]);
    timers[0].fn();
    await Promise.resolve();
    expect(updater.checkForUpdates).toHaveBeenCalledTimes(1);
  });

  it('tells the renderer each change', async () => {
    const { updater, controller, changes } = setUp();
    await controller.check(true);
    updater.emit('update-not-available');
    expect(changes).toEqual([
      { status: 'checking', manual: true },
      { status: 'up-to-date', checkedAt: 1000 },
    ]);
  });

  it('shows a failed check the user asked for, but not a background one', async () => {
    const { updater, controller } = setUp();
    await controller.check(false);
    updater.emit('error', new Error('net::ERR_INTERNET_DISCONNECTED'));
    expect(controller.state()).toEqual({ status: 'idle' });

    await controller.check(true);
    updater.emit('error', new Error('net::ERR_INTERNET_DISCONNECTED'));
    expect(controller.state()).toEqual({
      status: 'error',
      message: 'net::ERR_INTERNET_DISCONNECTED',
    });
  });

  it('covers a check that rejects without an error event', async () => {
    const { updater, controller } = setUp();
    updater.checkForUpdates.mockRejectedValueOnce(new Error('rate limited'));
    await controller.check(true);
    expect(controller.state()).toEqual({ status: 'error', message: 'rate limited' });
  });

  it('restarts into a downloaded update, silently, then runs the new version', () => {
    const { updater, controller } = setUp();
    expect(controller.install()).toBe(false); // nothing downloaded yet
    updater.emit('update-downloaded', { version: '0.2.0' });
    expect(controller.install()).toBe(true);
    expect(updater.quitAndInstall).toHaveBeenCalledWith(true, true);
  });

  it('follows a download from the updater’s events', () => {
    const { updater, changes } = setUp();
    updater.emit('update-available', { version: '0.2.0' });
    updater.emit('download-progress', { percent: 50.2 });
    updater.emit('download-progress', { percent: 50.4 }); // rounds to the same: no change sent
    updater.emit('update-downloaded', { version: '0.2.0' });
    expect(changes).toEqual([
      { status: 'downloading', version: '0.2.0', percent: 0 },
      { status: 'downloading', version: '0.2.0', percent: 50 },
      { status: 'ready', version: '0.2.0' },
    ]);
  });

  it('runs its own timers when none are given, and stops them', () => {
    vi.useFakeTimers();
    try {
      const updater = fakeUpdater();
      const controller = createUpdateController({
        updater,
        reason: null,
        onChange: () => {},
        inSession: () => false,
        log: { info: () => {}, warn: () => {} },
      });
      vi.advanceTimersByTime(FIRST_CHECK_MS);
      expect(updater.checkForUpdates).toHaveBeenCalledTimes(1);
      controller.stop();
      vi.advanceTimersByTime(CHECK_INTERVAL_MS);
      expect(updater.checkForUpdates).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('skips a check while a download is under way', async () => {
    const { updater, controller } = setUp();
    updater.emit('update-available', { version: '0.2.0' });
    await controller.check(true);
    expect(updater.checkForUpdates).not.toHaveBeenCalled();
  });

  it('never restarts in the middle of a session', () => {
    const { updater, controller } = setUp(true);
    updater.emit('update-downloaded', { version: '0.2.0' });
    expect(controller.install()).toBe(false);
    expect(updater.quitAndInstall).not.toHaveBeenCalled();
  });

  it('does nothing for a copy that cannot update', async () => {
    const changes: UpdateState[] = [];
    const controller = createUpdateController({
      updater: null,
      reason: 'portable',
      onChange: (state) => changes.push(state),
      inSession: () => false,
      log: { info: () => {}, warn: () => {} },
    });
    await controller.check(true);
    expect(controller.state()).toEqual({ status: 'unsupported', reason: 'portable' });
    expect(controller.install()).toBe(false);
    expect(changes).toEqual([]);
    controller.stop();
  });
});
