import type { UpdateState } from '../ipc/contract';

/**
 * Updates from GitHub Releases. electron-updater does the work: it reads
 * latest.yml from the newest release, downloads the installer (only the
 * changed blocks, using the blockmap) and runs it when the app quits. This
 * module turns its events into one state the app shows, checks on a
 * schedule, and refuses to restart in the middle of a session.
 */

/** The parts of electron-updater's `autoUpdater` this module uses (a fake in tests). */
export interface Updater {
  autoDownload: boolean;
  autoInstallOnAppQuit: boolean;
  on(event: 'checking-for-update', listener: () => void): unknown;
  on(event: 'update-not-available', listener: () => void): unknown;
  on(event: 'update-available', listener: (info: { version: string }) => void): unknown;
  on(event: 'download-progress', listener: (progress: { percent: number }) => void): unknown;
  on(event: 'update-downloaded', listener: (info: { version: string }) => void): unknown;
  on(event: 'error', listener: (error: Error) => void): unknown;
  checkForUpdates(): Promise<unknown>;
  quitAndInstall(isSilent?: boolean, isForceRunAfter?: boolean): void;
}

/** Why this copy doesn't update itself, if it doesn't. */
export function unsupportedReason(env: {
  isPackaged: boolean;
  portableFile: string | undefined;
  nodeEnv: string | undefined;
}): 'development' | 'portable' | null {
  if (!env.isPackaged || env.nodeEnv === 'test') return 'development';
  // The portable .exe unpacks to a temporary folder each run; there is nothing to update in place
  if (env.portableFile) return 'portable';
  return null;
}

export type UpdaterEvent =
  | { type: 'checking'; manual: boolean }
  | { type: 'not-available'; at: number }
  | { type: 'available'; version: string }
  | { type: 'progress'; percent: number }
  | { type: 'downloaded'; version: string }
  | { type: 'error'; message: string; manual: boolean };

/** The state after an updater event. A downloaded update stays ready whatever happens next. */
export function nextUpdateState(state: UpdateState, event: UpdaterEvent): UpdateState {
  if (state.status === 'ready' || state.status === 'unsupported') return state;
  switch (event.type) {
    case 'checking':
      // A background check while downloading changes nothing on screen
      if (state.status === 'downloading') return state;
      return { status: 'checking', manual: event.manual };
    case 'not-available':
      return { status: 'up-to-date', checkedAt: event.at };
    case 'available':
      return { status: 'downloading', version: event.version, percent: 0 };
    case 'progress': {
      if (state.status !== 'downloading') return state;
      // Whole percents: the renderer hears of a change at most 100 times a download
      const percent = Math.max(0, Math.min(100, Math.round(event.percent)));
      return percent === state.percent ? state : { ...state, percent };
    }
    case 'downloaded':
      return { status: 'ready', version: event.version };
    case 'error':
      // Only a check the user asked for reports a failure; a background one tries again later
      if (event.manual) return { status: 'error', message: event.message };
      return state.status === 'checking' || state.status === 'downloading'
        ? { status: 'idle' }
        : state;
  }
}

/** First check after launch, then every few hours. */
export const FIRST_CHECK_MS = 30_000;
export const CHECK_INTERVAL_MS = 6 * 60 * 60_000;

export interface UpdateController {
  state(): UpdateState;
  check(manual: boolean): Promise<void>;
  /** Restarts into the downloaded update; false (and nothing happens) mid-session or when none is ready. */
  install(): boolean;
  /** Stops the schedule (tests). */
  stop(): void;
}

interface ControllerOptions {
  /** null when this copy can't update; then nothing is checked. */
  updater: Updater | null;
  reason: 'development' | 'portable' | null;
  /** Called on every change, to tell the renderer. */
  onChange: (state: UpdateState) => void;
  /** A session is running or paused: don't restart under it. */
  inSession: () => boolean;
  now?: () => number;
  log: { info: (...args: unknown[]) => void; warn: (...args: unknown[]) => void };
  schedule?: {
    setTimeout: (fn: () => void, ms: number) => unknown;
    setInterval: (fn: () => void, ms: number) => unknown;
    clear: (handle: unknown) => void;
  };
}

export function createUpdateController(options: ControllerOptions): UpdateController {
  const { updater, onChange, log } = options;
  const now = options.now ?? Date.now;
  const timers = options.schedule ?? {
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    setInterval: (fn, ms) => setInterval(fn, ms),
    clear: (handle) => clearTimeout(handle as NodeJS.Timeout),
  };

  let state: UpdateState = options.reason
    ? { status: 'unsupported', reason: options.reason }
    : { status: 'idle' };
  let manual = false;

  const apply = (event: UpdaterEvent) => {
    const next = nextUpdateState(state, event);
    if (next === state) return;
    state = next;
    onChange(state);
  };

  const handles: unknown[] = [];
  if (updater) {
    updater.autoDownload = true;
    updater.autoInstallOnAppQuit = true;
    updater.on('checking-for-update', () => apply({ type: 'checking', manual }));
    updater.on('update-not-available', () => apply({ type: 'not-available', at: now() }));
    updater.on('update-available', ({ version }) => {
      log.info(`Update ${version} available; downloading`);
      apply({ type: 'available', version });
    });
    updater.on('download-progress', ({ percent }) => apply({ type: 'progress', percent }));
    updater.on('update-downloaded', ({ version }) => {
      log.info(`Update ${version} downloaded; it installs on quit`);
      apply({ type: 'downloaded', version });
    });
    updater.on('error', (error) => {
      log.warn('Update check failed:', error.message);
      apply({ type: 'error', message: error.message, manual });
    });

    const background = () => void check(false);
    handles.push(timers.setTimeout(background, FIRST_CHECK_MS));
    handles.push(timers.setInterval(background, CHECK_INTERVAL_MS));
    // The packaged-app test (scripts/smoke.mjs) looks for this line
    log.info('Updates are on');
  }

  async function check(isManual: boolean): Promise<void> {
    if (!updater || state.status === 'ready' || state.status === 'downloading') return;
    manual = isManual;
    try {
      await updater.checkForUpdates();
    } catch (error) {
      // Usually also emitted as 'error'; this covers a rejection without one
      apply({
        type: 'error',
        message: error instanceof Error ? error.message : String(error),
        manual: isManual,
      });
    }
  }

  return {
    state: () => state,
    check,
    install() {
      if (!updater || state.status !== 'ready' || options.inSession()) return false;
      // Silent: the installer reuses the folder chosen at install time; then start the new version
      updater.quitAndInstall(true, true);
      return true;
    },
    stop() {
      handles.forEach((handle) => timers.clear(handle));
    },
  };
}
