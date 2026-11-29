/**
 * The focus timer as Windows sees it: the commands the tray, the taskbar, the
 * jump list and notification buttons can send, and the status the app reports
 * back for them to show. Shared by the renderer and the main process, so
 * relative imports only and no React.
 */

export const TIMER_COMMANDS = [
  'start-focus',
  'start-break',
  'pause',
  'resume',
  'skip',
  'stop',
  'extend',
] as const;

export type TimerCommand = (typeof TIMER_COMMANDS)[number];

export function isTimerCommand(value: unknown): value is TimerCommand {
  return typeof value === 'string' && (TIMER_COMMANDS as readonly string[]).includes(value);
}

/** Minutes that "5 more minutes" adds. */
export const EXTEND_MINUTES = 5;

/** A button on a notification, and what it does. */
export interface NotificationAction {
  command: TimerCommand;
  label: string;
}

/** What the main process needs to draw the timer outside the window. */
export interface TimerStatus {
  phase: 'idle' | 'running' | 'paused' | 'complete';
  isBreak: boolean;
  /** Paused before a block that hasn't started (Pause between blocks). */
  isWaiting: boolean;
  /** Another segment follows this one, so this one can be skipped. */
  canSkip: boolean;
  /** Share of the current segment done, 0 to 1. */
  progress: number;
  /** Whole minutes left in the current segment, rounded up. */
  minutesLeft: number;
}

export const IDLE_STATUS: TimerStatus = {
  phase: 'idle',
  isBreak: false,
  isWaiting: false,
  canSkip: false,
  progress: 0,
  minutesLeft: 0,
};

/** The timer's values as `useFocusTimer` gives them. */
export interface TimerReading {
  phase: TimerStatus['phase'];
  isBreak: boolean;
  isWaiting: boolean;
  segmentIndex: number;
  segmentCount: number;
  /** 0 to 100. */
  progress: number;
  remainingSeconds: number;
}

/**
 * The status to report. Progress is rounded to a hundredth, so the status
 * changes (and crosses to the main process) a few hundred times a segment at
 * most, not on every tick.
 */
export function timerStatusOf(t: TimerReading): TimerStatus {
  if (t.phase === 'idle' || t.phase === 'complete') return { ...IDLE_STATUS, phase: t.phase };
  return {
    phase: t.phase,
    isBreak: t.isBreak,
    isWaiting: t.isWaiting,
    canSkip: t.segmentIndex < t.segmentCount - 1,
    progress: Math.round(Math.max(0, Math.min(100, t.progress))) / 100,
    minutesLeft: Math.ceil(t.remainingSeconds / 60),
  };
}

export function sameStatus(a: TimerStatus, b: TimerStatus): boolean {
  return (
    a.phase === b.phase &&
    a.isBreak === b.isBreak &&
    a.isWaiting === b.isWaiting &&
    a.canSkip === b.canSkip &&
    a.progress === b.progress &&
    a.minutesLeft === b.minutesLeft
  );
}
