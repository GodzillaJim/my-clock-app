import { describe, expect, it } from 'vitest';
import type Database from 'better-sqlite3';
import { closeActionOf, savedCloseAction } from '../electron/main/closeAction';

describe('closeActionOf', () => {
  it('uses the saved choice', () => {
    expect(closeActionOf({ closeAction: 'quit' })).toBe('quit');
    expect(closeActionOf({ closeAction: 'tray', minimizeToSystemTray: false })).toBe('tray');
  });

  it('maps the old tray switch, turned off, to quit', () => {
    expect(closeActionOf({ minimizeToSystemTray: false })).toBe('quit');
    expect(closeActionOf({ minimizeToSystemTray: true })).toBe('tray');
  });

  it('keeps to the tray when nothing usable is saved', () => {
    expect(closeActionOf(undefined)).toBe('tray');
    expect(closeActionOf({ closeAction: 'explode' })).toBe('tray');
  });
});

describe('savedCloseAction', () => {
  const dbWith = (value: unknown) =>
    ({
      prepare: () => ({ get: () => (value === undefined ? undefined : { value }) }),
    }) as unknown as Database.Database;

  it('reads the choice from the saved app state', () => {
    expect(savedCloseAction(dbWith(JSON.stringify({ settings: { closeAction: 'quit' } })))).toBe(
      'quit',
    );
    expect(savedCloseAction(dbWith(undefined))).toBe('tray');
  });

  it('keeps to the tray when the database fails', () => {
    const broken = {
      prepare: () => {
        throw new Error('closed');
      },
    } as unknown as Database.Database;
    expect(savedCloseAction(broken)).toBe('tray');
  });
});
