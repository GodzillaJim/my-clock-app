import { describe, expect, it } from 'vitest';
import {
  commandFromArgv,
  jumpListTasks,
  sessionControls,
  statusLine,
  taskbarProgress,
  thumbnailControls,
  windowTitle,
} from '../electron/main/sessionControls';
import { glyphBitmap } from '../electron/main/glyphs';
import { IDLE_STATUS, type TimerStatus } from '../src/features/timer/commands';

const running: TimerStatus = {
  phase: 'running',
  isBreak: false,
  isWaiting: false,
  canSkip: true,
  progress: 0.4,
  minutesLeft: 15,
};
const labels = (s: TimerStatus) => sessionControls(s).map((c) => c.label);

describe('sessionControls', () => {
  it('offers the two ways to begin when nothing runs', () => {
    expect(labels(IDLE_STATUS)).toEqual(['Start focus', 'Start a break']);
    expect(labels({ ...IDLE_STATUS, phase: 'complete' })).toEqual(['Start focus', 'Start a break']);
  });

  it('matches the app’s own buttons in a session', () => {
    expect(labels(running)).toEqual(['Pause', 'Skip to the break', 'Stop session']);
    expect(labels({ ...running, isBreak: true })).toEqual([
      'Pause',
      'Skip the break',
      'Stop session',
    ]);
    expect(labels({ ...running, phase: 'paused' })).toEqual([
      'Resume',
      'Skip to the break',
      'Stop session',
    ]);
    expect(labels({ ...running, phase: 'paused', isWaiting: true, isBreak: true })).toEqual([
      'Start break',
      'Skip the break',
      'Stop session',
    ]);
    expect(labels({ ...running, phase: 'paused', isWaiting: true, canSkip: false })).toEqual([
      'Start focus',
      'Stop session',
    ]);
  });

  it('gives each thumbnail button a symbol, leaving out the break', () => {
    expect(thumbnailControls(IDLE_STATUS).map((c) => [c.command, c.glyph])).toEqual([
      ['start-focus', 'play'],
    ]);
    expect(thumbnailControls(running).map((c) => c.glyph)).toEqual(['pause', 'next', 'stop']);
  });
});

describe('statusLine', () => {
  it('says what runs and how long is left', () => {
    expect(statusLine(running)).toBe('Focus, 15 min left');
    expect(statusLine({ ...running, isBreak: true, minutesLeft: 3 })).toBe('Break, 3 min left');
    expect(statusLine({ ...running, phase: 'paused' })).toBe('Paused, 15 min left');
    expect(statusLine({ ...running, phase: 'paused', isWaiting: true, isBreak: true })).toBe(
      'Break next',
    );
    expect(windowTitle(IDLE_STATUS)).toBe('Focus Sessions - Ready');
  });
});

describe('taskbarProgress', () => {
  it('fills with the segment, yellow when paused, and goes away when idle', () => {
    expect(taskbarProgress(running)).toEqual({ progress: 0.4, mode: 'normal' });
    expect(taskbarProgress({ ...running, progress: 0 })).toEqual({
      progress: 0.01,
      mode: 'normal',
    });
    expect(taskbarProgress({ ...running, phase: 'paused' })).toEqual({
      progress: 0.4,
      mode: 'paused',
    });
    expect(taskbarProgress({ ...running, phase: 'paused', isWaiting: true })).toEqual({
      progress: 1,
      mode: 'paused',
    });
    expect(taskbarProgress(IDLE_STATUS)).toEqual({ progress: -1, mode: 'none' });
  });
});

describe('jump list', () => {
  it('launches the app with a command flag, quoting paths with spaces', () => {
    const [focus, rest] = jumpListTasks('C:\\Program Files\\electron.exe', ['C:\\My Apps\\focus']);
    expect(focus).toMatchObject({
      title: 'Start focus',
      program: 'C:\\Program Files\\electron.exe',
      arguments: '"C:\\My Apps\\focus" --focus-command=start-focus',
    });
    expect(rest.arguments).toBe('"C:\\My Apps\\focus" --focus-command=start-break');
    expect(jumpListTasks('Focus.exe', [])[0].arguments).toBe('--focus-command=start-focus');
  });

  it('reads back only the start commands from a command line', () => {
    expect(commandFromArgv(['Focus.exe', '--focus-command=start-break'])).toBe('start-break');
    expect(commandFromArgv(['Focus.exe', '--focus-command=stop'])).toBeNull();
    expect(commandFromArgv(['Focus.exe', '--focus-command=rm'])).toBeNull();
    expect(commandFromArgv(['Focus.exe'])).toBeNull();
  });
});

describe('glyphBitmap', () => {
  const alphaAt = (buffer: Buffer, size: number, x: number, y: number) =>
    buffer[(y * size + x) * 4 + 3];

  it('draws the shape solid inside, clear outside, with soft edges', () => {
    const size = 32;
    const stop = glyphBitmap('stop', size, [255, 255, 255]);
    expect(stop).toHaveLength(size * size * 4);
    expect(alphaAt(stop, size, 16, 16)).toBe(255);
    expect(alphaAt(stop, size, 2, 2)).toBe(0);
    // The triangle's slanted sides cross pixels, which come out part covered
    const edge = glyphBitmap('play', size, [255, 255, 255]);
    const partial = [...Array(size * size).keys()].filter((i) => {
      const a = edge[i * 4 + 3];
      return a > 0 && a < 255;
    });
    expect(partial.length).toBeGreaterThan(0);
  });

  it('stores colour as premultiplied BGRA', () => {
    const [b, g, r, a] = glyphBitmap('stop', 8, [200, 100, 50]).subarray((4 * 8 + 4) * 4);
    expect([b, g, r, a]).toEqual([50, 100, 200, 255]);
  });

  it('draws each symbol differently', () => {
    const glyphs = (['play', 'pause', 'next', 'stop'] as const).map((g) =>
      glyphBitmap(g, 16, [255, 255, 255]).toString('base64'),
    );
    expect(new Set(glyphs).size).toBe(4);
  });
});
