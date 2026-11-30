import { DEFAULT_SETTINGS, type AppSettings, type AppState } from '@/features/timer/types';
import type { FocusDb } from '../db';
import { createLogger } from '@/services/logger';
import { localDate } from '@/lib/dates';

const log = createLogger('settings');

/** Settings that were stored but never did anything, removed in #120. */
interface RetiredSettings {
  uiTheme?: unknown;
  resumeStrategy?: unknown;
  showSessionStartTime?: unknown;
  autoStartBreaks?: unknown;
  autoStartNextSession?: unknown;
  minimizeToSystemTray?: unknown;
}

/**
 * Saved settings brought up to the current shape: settings added in newer versions get
 * their defaults, and retired ones are dropped or mapped onto their successors:
 * - The retired visual styles (`uiTheme`): Deep Focus was always dark, so it becomes
 *   the dark theme; Aerogel keeps its setting.
 * - Someone who turned off "Minimize to system tray" wanted closing to quit, which
 *   `closeAction` now does.
 * - The auto-start switches never worked (blocks always ran back to back), so they
 *   don't decide `pauseBetweenBlocks`; it starts off, as the app always behaved.
 * - Sound sets came after the per-moment sound choices: anyone who changed one of
 *   those stays on Classic; everyone else moves to Bowl.
 */
export function migrateSettings(saved: unknown): AppSettings {
  const {
    uiTheme,
    minimizeToSystemTray,
    resumeStrategy: _resume,
    showSessionStartTime: _startTime,
    autoStartBreaks: _breaks,
    autoStartNextSession: _next,
    ...rest
  } = (saved ?? {}) as Partial<AppSettings> & RetiredSettings;
  const settings: AppSettings = { ...DEFAULT_SETTINGS, ...rest };
  if (uiTheme === 'deepFocus') settings.theme = 'dark';
  if (rest.closeAction === undefined && minimizeToSystemTray === false) {
    settings.closeAction = 'quit';
  }
  // Someone who picked their own sounds before sound sets existed keeps them
  if (
    rest.soundSet === undefined &&
    (pickedSound(rest.sessionCompleteSound) || pickedSound(rest.breakCompleteSound))
  ) {
    settings.soundSet = 'classic';
  }
  return settings;
}

const pickedSound = (name: string | undefined) => name !== undefined && name !== 'default';

/** App state and settings, stored as one key-value document. */
export function createSettingsService(db: FocusDb) {
  return {
    /** The saved state with today's defaults filled in; defaults if nothing is saved. */
    async load(): Promise<AppState> {
      const defaults: AppState = {
        version: '1.0.0',
        currentSession: null,
        dailyHistory: null,
        settings: DEFAULT_SETTINGS,
        lastActiveDate: localDate(),
        welcomed: false,
      };
      try {
        const saved = await db.kv.get('app_state');
        if (!saved) return defaults;
        const state: AppState = {
          ...defaults,
          ...saved,
          settings: migrateSettings(saved.settings),
          // State saved before the welcome screen existed belongs to someone who knows the app
          welcomed: saved.welcomed ?? true,
        };
        if (state.lastActiveDate !== localDate()) {
          state.currentSession = null;
          state.lastActiveDate = localDate();
        }
        return state;
      } catch (error) {
        log.error('Failed to load app state:', error);
        return defaults;
      }
    },

    async save(state: AppState): Promise<void> {
      await db.kv.set('app_state', state);
    },

    /** Records that the welcome screen is done, with the layout chosen there. */
    async finishWelcome(layout: AppSettings['layout']): Promise<AppSettings> {
      const state = await this.load();
      const settings = { ...state.settings, layout };
      await this.save({ ...state, settings, welcomed: true });
      return settings;
    },
  };
}
