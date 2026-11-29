import { describe, expect, it } from 'vitest';
import type Database from 'better-sqlite3';
import {
  chromeColors,
  savedThemeSource,
  themeSourceOf,
  titleBarOverlay,
} from '../electron/main/windowChrome';
import { colorScheme, titleBarHeight } from '../src/theme/tokens';

describe('window chrome', () => {
  it('reads the theme setting, falling back to the system', () => {
    expect(themeSourceOf({ theme: 'dark' })).toBe('dark');
    expect(themeSourceOf({ theme: 'light' })).toBe('light');
    expect(themeSourceOf({ theme: 'system' })).toBe('system');
    expect(themeSourceOf({ theme: 'purple' })).toBe('system');
    expect(themeSourceOf(undefined)).toBe('system');
  });

  it('colours the window buttons like the title strip: page background, primary text', () => {
    expect(chromeColors(true)).toEqual({
      color: colorScheme(true).surface.page,
      symbolColor: colorScheme(true).text.primary,
    });
    expect(titleBarOverlay(chromeColors(false))).toMatchObject({ height: titleBarHeight });
  });
});

describe('savedThemeSource', () => {
  const dbWith = (value: unknown) =>
    ({
      prepare: () => ({ get: () => (value === undefined ? undefined : { value }) }),
    }) as unknown as Database.Database;

  it('reads the theme from the saved app state, or follows the system', () => {
    expect(savedThemeSource(dbWith(JSON.stringify({ settings: { theme: 'dark' } })))).toBe('dark');
    expect(savedThemeSource(dbWith(undefined))).toBe('system');
    const broken = {
      prepare: () => {
        throw new Error('closed');
      },
    } as unknown as Database.Database;
    expect(savedThemeSource(broken)).toBe('system');
  });
});
