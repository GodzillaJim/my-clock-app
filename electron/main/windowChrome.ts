import type Database from 'better-sqlite3';
import * as kvRepo from './database/repositories/kvRepo';
import { colorScheme, titleBarHeight } from '../../src/theme/tokens';

/**
 * The window's frame. The app draws its own title strip (src/components/
 * TitleBar.tsx) and Windows draws the minimise, maximise and close buttons
 * over its right end, in the strip's colours. The renderer reports those
 * colours as the theme changes; until it does (at launch), they come from the
 * saved theme setting.
 */

export type ThemeSource = 'system' | 'light' | 'dark';

export interface WindowChrome {
  /** The window buttons' background: the strip's (and the window's) background. */
  color: string;
  /** The buttons' symbols. */
  symbolColor: string;
}

/** The theme setting, from saved settings; the system's when unset or unreadable. */
export function themeSourceOf(settings: unknown): ThemeSource {
  const theme = (settings as { theme?: unknown } | null | undefined)?.theme;
  return theme === 'light' || theme === 'dark' ? theme : 'system';
}

export function savedThemeSource(db: Database.Database): ThemeSource {
  try {
    return themeSourceOf(kvRepo.get(db, 'app_state')?.settings);
  } catch {
    return 'system';
  }
}

/** The strip's colours for a scheme, as the renderer draws them. */
export function chromeColors(dark: boolean): WindowChrome {
  const scheme = colorScheme(dark);
  return { color: scheme.surface.page, symbolColor: scheme.text.primary };
}

/** Electron's `titleBarOverlay` for the given colours. */
export const titleBarOverlay = (chrome: WindowChrome) => ({ ...chrome, height: titleBarHeight });
