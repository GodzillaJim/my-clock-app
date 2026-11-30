import { describe, expect, it } from 'vitest';
import { createMemoryDb } from '@/services/db';
import { createSettingsService, migrateSettings } from '@/services/domain/settings';
import { DEFAULT_SETTINGS, type AppState } from '@/features/timer/types';

describe('settings service: the welcome', () => {
  it('welcomes a fresh install', async () => {
    const service = createSettingsService(createMemoryDb());
    expect((await service.load()).welcomed).toBe(false);
  });

  it('skips the welcome for state saved before it existed', async () => {
    const db = createMemoryDb();
    await db.kv.set('app_state', {
      version: '1.0.0',
      currentSession: null,
      dailyHistory: null,
      settings: DEFAULT_SETTINGS,
      lastActiveDate: '2026-01-01',
    } as AppState);
    expect((await createSettingsService(db).load()).welcomed).toBe(true);
  });

  it('remembers the welcome and the layout chosen there, keeping other settings', async () => {
    const service = createSettingsService(createMemoryDb());
    const settings = await service.finishWelcome('dashboard');
    expect(settings).toEqual({ ...DEFAULT_SETTINGS, layout: 'dashboard' });
    const state = await service.load();
    expect(state.welcomed).toBe(true);
    expect(state.settings.layout).toBe('dashboard');
  });
});

describe('migrateSettings', () => {
  it('drops the settings that never did anything', () => {
    const settings = migrateSettings({
      ...DEFAULT_SETTINGS,
      resumeStrategy: 'pause',
      showSessionStartTime: true,
      autoStartBreaks: true,
      autoStartNextSession: true,
      minimizeToSystemTray: true,
    });
    expect(settings).toEqual(DEFAULT_SETTINGS);
  });

  it('turns an old "minimize to tray: off" into quitting on close', () => {
    expect(migrateSettings({ minimizeToSystemTray: false }).closeAction).toBe('quit');
    expect(migrateSettings({ minimizeToSystemTray: false, closeAction: 'tray' }).closeAction).toBe(
      'tray',
    );
  });

  it('starts with blocks running back to back, as the app always behaved', () => {
    expect(migrateSettings({ autoStartBreaks: false }).pauseBetweenBlocks).toBe(false);
  });

  it('keeps sounds someone chose before sound sets existed, and gives everyone else Bowl', () => {
    const { soundSet: _new, ...before } = DEFAULT_SETTINGS;
    expect(migrateSettings(before).soundSet).toBe('bowl');
    expect(migrateSettings({ ...before, sessionCompleteSound: 'chime' }).soundSet).toBe('classic');
    expect(migrateSettings({ ...before, breakCompleteSound: 'soft' }).soundSet).toBe('classic');
    // A set chosen since is never overridden
    expect(
      migrateSettings({ ...before, breakCompleteSound: 'soft', soundSet: 'bowl' }).soundSet,
    ).toBe('bowl');
  });
});
