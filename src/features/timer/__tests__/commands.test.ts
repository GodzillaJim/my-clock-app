import { describe, expect, it, vi } from 'vitest';
import {
  IDLE_STATUS,
  isTimerCommand,
  sameStatus,
  timerStatusOf,
  type TimerReading,
} from '../commands';
import { runTimerCommand } from '../FocusTimerContext';

const reading: TimerReading = {
  phase: 'running',
  isBreak: false,
  isWaiting: false,
  segmentIndex: 0,
  segmentCount: 3,
  progress: 40.4,
  remainingSeconds: 61,
};

describe('timerStatusOf', () => {
  it('reports the segment rounded, so small changes send nothing new', () => {
    expect(timerStatusOf(reading)).toEqual({
      phase: 'running',
      isBreak: false,
      isWaiting: false,
      canSkip: true,
      progress: 0.4,
      minutesLeft: 2,
    });
    expect(sameStatus(timerStatusOf(reading), timerStatusOf({ ...reading, progress: 40.2 }))).toBe(
      true,
    );
    expect(sameStatus(timerStatusOf(reading), timerStatusOf({ ...reading, progress: 41 }))).toBe(
      false,
    );
  });

  it('cannot skip the last segment', () => {
    expect(timerStatusOf({ ...reading, segmentIndex: 2 }).canSkip).toBe(false);
  });

  it('is plain idle with no session', () => {
    expect(timerStatusOf({ ...reading, phase: 'idle' })).toEqual(IDLE_STATUS);
    expect(timerStatusOf({ ...reading, phase: 'complete' }).phase).toBe('complete');
  });
});

describe('isTimerCommand', () => {
  it('accepts only the timer commands', () => {
    expect(isTimerCommand('start-break')).toBe(true);
    expect(isTimerCommand('format-disk')).toBe(false);
    expect(isTimerCommand(undefined)).toBe(false);
  });
});

describe('runTimerCommand', () => {
  const settings = { focusDuration: 25, shortBreakDuration: 5 };
  const target = (over: Partial<Parameters<typeof runTimerCommand>[1]> = {}) => {
    const actions = {
      start: vi.fn(),
      startBreak: vi.fn(),
      resume: vi.fn(),
      pause: vi.fn(),
      skip: vi.fn(),
      stop: vi.fn(),
      reset: vi.fn(),
      extend: vi.fn(),
    };
    const t = {
      phase: 'idle' as const,
      hasSession: false,
      isBreak: false,
      isPaused: false,
      segmentIndex: 0,
      segmentCount: 0,
      actions: actions as unknown as Parameters<typeof runTimerCommand>[1]['actions'],
      ...over,
    };
    return { t, actions };
  };
  const called = (actions: Record<string, ReturnType<typeof vi.fn>>) =>
    Object.entries(actions)
      .filter(([, fn]) => fn.mock.calls.length > 0)
      .map(([name]) => name);

  const inSession = (over: object) =>
    target({ phase: 'running', hasSession: true, segmentCount: 3, ...over });

  it.each([
    ['start-focus', target(), ['start']],
    ['start-focus', target({ phase: 'complete' }), ['start', 'reset']],
    ['start-focus', inSession({ isPaused: true, phase: 'paused' }), ['resume']],
    ['start-focus', inSession({}), []],
    ['start-focus', inSession({ isBreak: true, segmentIndex: 1 }), ['skip']],
    ['start-focus', inSession({ isBreak: true, segmentIndex: 2 }), ['start', 'stop']],
    ['start-break', target(), ['startBreak']],
    ['start-break', inSession({}), ['skip']],
    ['start-break', inSession({ segmentIndex: 2 }), ['startBreak', 'stop']],
    ['start-break', inSession({ isBreak: true, isPaused: true, phase: 'paused' }), ['resume']],
    ['extend', inSession({}), ['extend']],
  ] as const)('%s → %j', (command, { t, actions }, expected) => {
    runTimerCommand(command, t, settings, 25);
    expect(called(actions).sort()).toEqual([...expected].sort());
  });

  it('starts the planned length and the break from the settings', () => {
    const { t, actions } = target();
    runTimerCommand('start-focus', t, settings, 50);
    expect(actions.start).toHaveBeenCalledWith(50, settings);
    runTimerCommand('start-break', t, settings, 50);
    expect(actions.startBreak).toHaveBeenCalledWith(settings);
  });
});
