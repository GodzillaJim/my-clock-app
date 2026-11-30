import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '@/features/timer/types';
import { notificationService } from '../notificationService';

afterEach(() => {
  delete window.electronAPI;
  document.querySelector('.visual-notification')?.remove();
});

const settings = {
  ...DEFAULT_SETTINGS,
  enableSystemNotifications: true,
  enableAudioNotifications: false,
  enableVisualNotifications: false,
};

describe('notificationService', () => {
  it('hands Windows the buttons and whether to stay, not only the text', async () => {
    const sessionNotification = vi.fn(() => Promise.resolve());
    window.electronAPI = { sessionNotification } as unknown as NonNullable<Window['electronAPI']>;
    vi.stubGlobal('Notification', function Notification() {});
    notificationService.setSettings(settings);

    await notificationService.showNotification({
      type: 'break_complete',
      title: 'Time for a break',
      body: 'That block is done.',
      actions: [{ command: 'skip', label: 'Skip the break' }],
      sticky: true,
      timestamp: new Date(),
    });

    expect(sessionNotification).toHaveBeenCalledWith({
      title: 'Time for a break',
      body: 'That block is done.',
      actions: [{ command: 'skip', label: 'Skip the break' }],
      sticky: true,
    });
    vi.unstubAllGlobals();
  });

  it('shows nothing in Windows when system notifications are off', async () => {
    const sessionNotification = vi.fn(() => Promise.resolve());
    window.electronAPI = { sessionNotification } as unknown as NonNullable<Window['electronAPI']>;
    vi.stubGlobal('Notification', function Notification() {});
    notificationService.setSettings({ ...settings, enableSystemNotifications: false });
    await notificationService.showNotification({
      type: 'session_complete',
      title: 'Session done',
      body: 'x',
      timestamp: new Date(),
    });
    expect(sessionNotification).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('shows the in-app toast as text, never markup', async () => {
    notificationService.setSettings({
      ...settings,
      enableSystemNotifications: false,
      enableVisualNotifications: true,
    });
    await notificationService.showNotification({
      type: 'session_complete',
      title: '<img src=x onerror=alert(1)>',
      body: 'Done.',
      timestamp: new Date(),
    });
    const toast = document.querySelector('.visual-notification')!;
    expect(toast.getAttribute('role')).toBe('status');
    expect(toast.querySelector('h3')!.textContent).toBe('<img src=x onerror=alert(1)>');
    expect(toast.querySelector('img')).toBeNull();
  });

  describe('sounds', () => {
    // The sound to play is decided before any audio is made: watch that decision
    const played = () => {
      const playSound = vi
        .spyOn(
          notificationService as unknown as { playSound: (n: string) => Promise<void> },
          'playSound',
        )
        .mockResolvedValue();
      return playSound;
    };
    const quiet = { ...settings, enableSystemNotifications: false, enableAudioNotifications: true };
    afterEach(() => vi.restoreAllMocks());

    it('plays the sound for the moment a notification marks, from the chosen set', async () => {
      const playSound = played();
      notificationService.setSettings(quiet);
      const base = { title: 't', body: 'b', timestamp: new Date() };
      await notificationService.showNotification({
        ...base,
        type: 'break_complete',
        cue: 'focus-end',
      });
      await notificationService.showNotification({
        ...base,
        type: 'session_start',
        cue: 'break-end',
      });
      await notificationService.showNotification({
        ...base,
        type: 'session_complete',
        cue: 'timer-done',
      });
      expect(playSound.mock.calls.map(([name]) => name)).toEqual([
        'bowl-down',
        'bowl-up',
        'bowl-timer',
      ]);
    });

    it('works out the moment from the type when there is no cue', async () => {
      const playSound = played();
      notificationService.setSettings(quiet);
      const base = { title: 't', body: 'b', timestamp: new Date() };
      await notificationService.showNotification({ ...base, type: 'session_complete' });
      await notificationService.showNotification({ ...base, type: 'break_reminder' });
      expect(playSound.mock.calls.map(([name]) => name)).toEqual([
        'bowl-complete',
        'bowl-reminder',
      ]);
    });

    it('plays Classic with its own choices, and ticks in the chosen set', async () => {
      const playSound = played();
      notificationService.setSettings({
        ...quiet,
        soundSet: 'classic',
        sessionCompleteSound: 'chime',
        enableTickSound: true,
      });
      await notificationService.showNotification({
        type: 'session_complete',
        cue: 'session-complete',
        title: 't',
        body: 'b',
        timestamp: new Date(),
      });
      await notificationService.playTickSound();
      await notificationService.previewCue('tick', 'bowl');
      expect(playSound.mock.calls.map(([name]) => name)).toEqual(['chime', 'tick', 'bowl-tick']);
    });

    it('plays nothing while sounds are off', async () => {
      const playSound = played();
      notificationService.setSettings({ ...quiet, enableAudioNotifications: false });
      await notificationService.showNotification({
        type: 'session_complete',
        title: 't',
        body: 'b',
        timestamp: new Date(),
      });
      expect(playSound).not.toHaveBeenCalled();
    });
  });
});
