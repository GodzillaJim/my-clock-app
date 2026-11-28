import { describe, expect, it } from 'vitest';
import { createMemoryDb } from '@/services/db';
import { createSettingsService } from '@/services/domain/settings';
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
