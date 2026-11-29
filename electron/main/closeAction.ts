import type Database from 'better-sqlite3';
import * as kvRepo from './database/repositories/kvRepo';

export type CloseAction = 'tray' | 'quit';

/**
 * What closing the window does, from saved settings. Settings saved before
 * `closeAction` existed had a "Minimize to system tray" switch; turning it off
 * meant quit. (The renderer's `migrateSettings` maps it the same way.)
 */
export function closeActionOf(settings: unknown): CloseAction {
  const s = (settings ?? {}) as { closeAction?: unknown; minimizeToSystemTray?: unknown };
  if (s.closeAction === 'tray' || s.closeAction === 'quit') return s.closeAction;
  return s.minimizeToSystemTray === false ? 'quit' : 'tray';
}

/** The saved choice; the tray if the settings can't be read. */
export function savedCloseAction(db: Database.Database): CloseAction {
  try {
    return closeActionOf(kvRepo.get(db, 'app_state')?.settings);
  } catch {
    return 'tray';
  }
}
